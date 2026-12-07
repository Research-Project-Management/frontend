/**
 * command-bus.ts
 *
 * Concrete implementation of IEditorCommandBus (Coordinators Layer).
 * Decoupled type-safe command dispatcher and observer router for cross-pane interactions.
 * Supports both fire-and-forget `dispatch()` and async result-returning `execute()`.
 */

import { logger } from '@/shared/lib/logger';
import type {
  EditorCommand,
  CommandHandler,
  IEditorCommandBus,
  CommandTraceEntry,
  CommandBusMiddleware,
  CommandDispatchMiddleware,
  CommandExecuteMiddleware,
} from '@/features/editor/core/bus/command-bus.port';
import type { IEditorEngine } from '@/features/editor/domain/types/ports/editor-engine.port';
import {
  subscribeEditorEngineChanges,
  registerEditorEngine,
  unregisterEditorEngine,
  getEditorEngineForFile,
  getAllRegisteredEngines,
  setActiveEditorEngine,
  getActiveEditorEngine,
  getEditorEngineOrNoop,
  getActiveEditorContent,
  setActivePdfViewer,
  getActivePdfViewer,
  NOOP_EDITOR_ENGINE,
} from './engine-registry';
import { registerCapabilityGuardMiddleware } from './capability-guard.middleware';
import {
  getWorkspaceEpoch,
  isWorkspaceEpochCurrent,
} from '@/features/editor/domain/workspace/workspace-epoch';
import type { WorkspaceEpoch } from '@/features/editor/domain/types/mvcc-brands';

function assertExecuteResult<T>(
  _value: unknown,
  _next?: (cmd: EditorCommand) => Promise<T>,
): asserts _value is T {}

function isCommandOfType<K extends EditorCommand['type']>(
  cmd: EditorCommand,
  type: K,
): cmd is Extract<EditorCommand, { type: K }> {
  return cmd.type === type;
}

class EditorCommandBusImpl implements IEditorCommandBus {
  private handlers = new Map<string, Set<CommandHandler>>();
  private executors = new Map<string, (command: EditorCommand) => unknown>();
  private globalHandlers = new Set<CommandHandler>();
  private middlewares: CommandBusMiddleware[] = [];
  private cachedDispatchMiddlewares: CommandDispatchMiddleware[] = [];
  private cachedExecuteMiddlewares: CommandExecuteMiddleware[] = [];
  private readonly maxHistorySize = 100;
  private traceRing: Array<CommandTraceEntry | undefined> = new Array(100);
  private traceWriteCursor = 0;
  private traceCount = 0;
  private tracingEnabled = true;
  private bufferedCommands = new Map<
    string,
    Array<{ command: EditorCommand; expiresAt: number; workspaceEpoch: WorkspaceEpoch }>
  >();
  private maxBufferedPerType = 10;
  private errorReporter: (error: unknown, command: EditorCommand) => void = (err, cmd) => {
    logger.error(`[CommandBus] Error handling command "${cmd.type}"`, err);
  };

  private rebuildMiddlewareCaches(): void {
    this.cachedDispatchMiddlewares = this.middlewares
      .map((m) => m.onDispatch)
      .filter((fn): fn is CommandDispatchMiddleware => typeof fn === 'function');
    this.cachedExecuteMiddlewares = this.middlewares
      .map((m) => m.onExecute)
      .filter((fn): fn is CommandExecuteMiddleware => typeof fn === 'function');
  }

  public use(middleware: CommandBusMiddleware): () => void {
    this.middlewares.push(middleware);
    this.rebuildMiddlewareCaches();
    return () => {
      const idx = this.middlewares.indexOf(middleware);
      if (idx !== -1) {
        this.middlewares.splice(idx, 1);
        this.rebuildMiddlewareCaches();
      }
    };
  }

  public enableTracing(enabled: boolean): void {
    this.tracingEnabled = enabled;
  }

  public getTraceHistory(limit?: number): CommandTraceEntry[] {
    if (this.traceCount === 0) return [];
    const count = limit && limit > 0 ? Math.min(limit, this.traceCount) : this.traceCount;
    const oldestIdx =
      (this.traceWriteCursor - this.traceCount + this.maxHistorySize) % this.maxHistorySize;
    const startOffset = this.traceCount - count;
    const out = new Array<CommandTraceEntry>(count);
    for (let i = 0; i < count; i++) {
      const ringIdx = (oldestIdx + startOffset + i) % this.maxHistorySize;
      out[i] = this.traceRing[ringIdx]!;
    }
    return out;
  }

  public clearTraceHistory(): void {
    this.traceRing.fill(undefined);
    this.traceWriteCursor = 0;
    this.traceCount = 0;
  }

  public setErrorReporter(reporter: (error: unknown, command: EditorCommand) => void): void {
    this.errorReporter = reporter;
  }

  private recordTrace(entry: CommandTraceEntry): void {
    if (!this.tracingEnabled) return;
    this.traceRing[this.traceWriteCursor] = entry;
    this.traceWriteCursor = (this.traceWriteCursor + 1) % this.maxHistorySize;
    if (this.traceCount < this.maxHistorySize) {
      this.traceCount++;
    }
  }

  private notifySubscribers(cmd: EditorCommand): unknown {
    let dispatchError: unknown = undefined;

    // 1. Dispatch to type-specific handlers
    const typeHandlers = this.handlers.get(cmd.type);
    if (typeHandlers && typeHandlers.size > 0) {
      for (const handler of typeHandlers) {
        try {
          void handler(cmd);
        } catch (err) {
          dispatchError = err;
          this.errorReporter(err, cmd);
        }
      }
    } else if (
      cmd.type === 'sidebar:open-ai-panel' ||
      cmd.type === 'sidebar:open-panel'
    ) {
      // Buffer replayable viewlet commands (capped array per type) for up to 3000ms until component mounts
      const now = Date.now();
      const epoch = getWorkspaceEpoch();
      const queue = (this.bufferedCommands.get(cmd.type) ?? []).filter(
        (entry) => now <= entry.expiresAt && isWorkspaceEpochCurrent(entry.workspaceEpoch),
      );
      queue.push({
        command: cmd,
        expiresAt: now + 3000,
        workspaceEpoch: epoch,
      });
      if (queue.length > this.maxBufferedPerType) {
        queue.shift();
      }
      this.bufferedCommands.set(cmd.type, queue);
    }

    // 2. Dispatch to global observers
    for (const handler of this.globalHandlers) {
      try {
        void handler(cmd);
      } catch (err) {
        if (!dispatchError) dispatchError = err;
        this.errorReporter(err, cmd);
      }
    }

    return dispatchError;
  }

  public dispatch(command: EditorCommand): void {
    const dispatchMiddlewares = this.cachedDispatchMiddlewares;

    const invokeFinalDispatch = (cmd: EditorCommand) => {
      const startTime = performance.now();
      const dispatchError = this.notifySubscribers(cmd);

      this.recordTrace({
        command: cmd,
        timestamp: Date.now(),
        isExecute: false,
        durationMs: Math.round((performance.now() - startTime) * 100) / 100,
        error: dispatchError,
      });
    };

    if (dispatchMiddlewares.length === 0) {
      invokeFinalDispatch(command);
      return;
    }

    let index = 0;
    const next = (cmd: EditorCommand) => {
      if (index < dispatchMiddlewares.length) {
        const mw = dispatchMiddlewares[index++];
        mw(cmd, next);
      } else {
        invokeFinalDispatch(cmd);
      }
    };

    next(command);
  }

  public async execute<R = void>(command: EditorCommand): Promise<R> {
    const executeMiddlewares = this.cachedExecuteMiddlewares;
    let index = 0;

    const invokeFinalExecute = async (cmd: EditorCommand): Promise<R> => {
      const executor = this.executors.get(cmd.type);
      let result: unknown = undefined;
      const startTime = performance.now();

      if (executor) {
        try {
          result = await executor(cmd);
        } catch (err) {
          this.errorReporter(err, cmd);
          this.recordTrace({
            command: cmd,
            timestamp: Date.now(),
            isExecute: true,
            durationMs: Math.round((performance.now() - startTime) * 100) / 100,
            error: err,
          });
          throw err;
        }
      }

      this.recordTrace({
        command: cmd,
        timestamp: Date.now(),
        isExecute: true,
        durationMs: Math.round((performance.now() - startTime) * 100) / 100,
      });

      // Notify regular subscribers about the executed command without double-tracing
      this.notifySubscribers(cmd);

      assertExecuteResult(result, next);
      return result;
    };

    const next = async (cmd: EditorCommand): Promise<R> => {
      if (index < executeMiddlewares.length) {
        const mw = executeMiddlewares[index++];
        return mw<R>(cmd, next);
      }
      return invokeFinalExecute(cmd);
    };

    if (executeMiddlewares.length === 0) {
      return invokeFinalExecute(command);
    }

    return next(command);
  }

  public registerExecutor<K extends EditorCommand['type'], R = unknown>(
    type: K,
    executor: (command: Extract<EditorCommand, { type: K }>) => Promise<R> | R,
  ): () => void {
    const stored = (cmd: EditorCommand): unknown =>
      isCommandOfType(cmd, type) ? executor(cmd) : undefined;
    this.executors.set(type, stored);
    return () => {
      if (this.executors.get(type) === stored) {
        this.executors.delete(type);
      }
    };
  }

  public subscribe<K extends EditorCommand['type']>(
    type: K,
    handler: (command: Extract<EditorCommand, { type: K }>) => void,
  ): () => void {
    if (!this.handlers.has(type)) {
      this.handlers.set(type, new Set());
    }
    const set = this.handlers.get(type)!;
    const wrapped: CommandHandler = (cmd) => {
      if (isCommandOfType(cmd, type)) {
        handler(cmd);
      }
    };
    set.add(wrapped);

    // If there are freshly buffered commands for this type, replay all non-expired in FIFO order
    const bufferedQueue = this.bufferedCommands.get(type);
    if (bufferedQueue && bufferedQueue.length > 0) {
      const now = Date.now();
      this.bufferedCommands.delete(type);
      for (const entry of bufferedQueue) {
        if (now <= entry.expiresAt && isWorkspaceEpochCurrent(entry.workspaceEpoch)) {
          try {
            if (isCommandOfType(entry.command, type)) {
              handler(entry.command);
            }
          } catch (err) {
            this.errorReporter(err, entry.command);
          }
        }
      }
    }

    return () => {
      set.delete(wrapped);
      if (set.size === 0) {
        this.handlers.delete(type);
      }
    };
  }

  public subscribeAll(handler: CommandHandler): () => void {
    this.globalHandlers.add(handler);
    return () => {
      this.globalHandlers.delete(handler);
    };
  }

  public getSubscriberCount(type: EditorCommand['type']): number {
    return this.handlers.get(type)?.size ?? 0;
  }

  public clear(): void {
    this.handlers.clear();
    this.executors.clear();
    this.globalHandlers.clear();
    this.middlewares = [];
    this.cachedDispatchMiddlewares = [];
    this.cachedExecuteMiddlewares = [];
    this.clearTraceHistory();
    this.bufferedCommands.clear();
  }
}

const GLOBAL_BUS_KEY = Symbol.for('__FLUX_EDITOR_COMMAND_BUS__');
type GlobalWithBus = typeof globalThis & {
  [GLOBAL_BUS_KEY]?: EditorCommandBusImpl;
};
const globalWithBus = globalThis as GlobalWithBus;
if (!globalWithBus[GLOBAL_BUS_KEY]) {
  globalWithBus[GLOBAL_BUS_KEY] = new EditorCommandBusImpl();
}

export const editorCommandBus: EditorCommandBusImpl = globalWithBus[GLOBAL_BUS_KEY];

export type {
  EditorCommand,
  CommandHandler,
  IEditorCommandBus,
  CommandTraceEntry,
  CommandBusMiddleware,
  CommandDispatchMiddleware,
  CommandExecuteMiddleware,
};

// ── Active Engine & Viewer Registry (Extracted to ./engine-registry) ──────────

export {
  subscribeEditorEngineChanges,
  registerEditorEngine,
  unregisterEditorEngine,
  getEditorEngineForFile,
  getAllRegisteredEngines,
  setActiveEditorEngine,
  getActiveEditorEngine,
  getEditorEngineOrNoop,
  getActiveEditorContent,
  setActivePdfViewer,
  getActivePdfViewer,
  NOOP_EDITOR_ENGINE,
};

/**
 * Strategy Lookup Table Pattern: Visual Command -> Engine Execution Strategy
 */
const VISUAL_COMMAND_STRATEGIES: Readonly<
  Record<
    string,
    (
      engine: IEditorEngine,
      cmd?: { level?: 0 | 1 | 2 | 3; contentHtml?: string },
    ) => void
  >
> = Object.freeze({
  normal: (engine) => engine.format('normal'),
  title: (engine) => engine.format('title'),
  heading: (engine, cmd) => {
    const levelMap: Record<number, 'title' | 'section' | 'subsection' | 'subsubsection'> = {
      0: 'title',
      1: 'section',
      2: 'subsection',
      3: 'subsubsection',
    };
    engine.format(levelMap[cmd?.level ?? 1] ?? 'section');
  },
  bold: (engine) => engine.format('bold'),
  italic: (engine) => engine.format('italic'),
  underline: (engine) => engine.format('underline'),
  strikethrough: (engine) => engine.format('strikethrough'),
  strike: (engine) => engine.format('strikethrough'),
  code: (engine) => engine.format('code'),
  math: (engine) => engine.format('inlineMath'),
  inlineMath: (engine) => engine.format('inlineMath'),
  insertMath: (engine) => engine.format('inlineMath'),
  displayMath: (engine) => {
    engine.insertText('\\[\n  \n\\]\n');
    engine.focus();
  },
  equation: (engine) => engine.format('equation'),
  section: (engine) => engine.format('section'),
  subsection: (engine) => engine.format('subsection'),
  subsubsection: (engine) => engine.format('subsubsection'),
  paragraph: (engine) => engine.format('paragraph'),
  subparagraph: (engine) => engine.format('subparagraph'),
  bulletList: (engine) =>
    engine.wrapSelection('\\begin{itemize}\n  \\item ', '\n\\end{itemize}\n'),
  orderedList: (engine) =>
    engine.wrapSelection('\\begin{enumerate}\n  \\item ', '\n\\end{enumerate}\n'),
  quote: (engine) =>
    engine.wrapSelection('\\begin{quote}\n', '\n\\end{quote}\n'),
  codeBlock: (engine) =>
    engine.wrapSelection('\\begin{verbatim}\n', '\n\\end{verbatim}\n'),
  createLink: (engine, cmd) => {
    const rawUrl = (cmd?.contentHtml || 'https://').trim();
    engine.wrapSelection(`\\href{${rawUrl}}{`, '}', 'link');
  },
});

let activeContentSurfaceCount = 0;

/**
 * Registers an active CodeMirror surface that owns cursor/Yjs-preserving
 * `editor:set-content` handling, replacing the fragile subscriber-count heuristic.
 */
export function registerPrimaryContentSurface(): () => void {
  activeContentSurfaceCount++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeContentSurfaceCount = Math.max(0, activeContentSurfaceCount - 1);
  };
}

let defaultBridgesUnsub: Array<() => void> = [];

// Default bridges from Command Bus to Active Engine (Idempotent)
export function registerDefaultBridges(): void {
  for (const unsub of defaultBridgesUnsub) {
    unsub();
  }
  defaultBridgesUnsub = [];

  defaultBridgesUnsub.push(
    registerCapabilityGuardMiddleware(editorCommandBus),
    editorCommandBus.subscribe('editor:insert-text', (cmd) => {
      getEditorEngineOrNoop().insertText(cmd.text);
    }),
    editorCommandBus.subscribe('editor:focus', () => {
      getEditorEngineOrNoop().focus();
    }),
    editorCommandBus.subscribe('editor:set-content', (cmd) => {
      // If a live surface (e.g. useCodeMirrorBusSync) is registered,
      // let it apply cursor-preserving Yjs/CM6 diffs instead of clobbering the document.
      if (activeContentSurfaceCount > 0) {
        return;
      }
      if (cmd.fileId) {
        const target = getEditorEngineForFile(cmd.fileId);
        if (target) {
          target.setContent?.(cmd.content);
          return;
        }
      }
      getEditorEngineOrNoop().setContent?.(cmd.content);
    }),
    editorCommandBus.subscribe('editor:undo', () => {
      getEditorEngineOrNoop().undo();
    }),
    editorCommandBus.subscribe('editor:redo', () => {
      getEditorEngineOrNoop().redo();
    }),
    editorCommandBus.subscribe('editor:select-all', () => {
      const engine = getEditorEngineOrNoop();
      engine.selectAll();
      engine.focus();
    }),
    editorCommandBus.subscribe('editor:indent', () => {
      const engine = getEditorEngineOrNoop();
      engine.indent();
      engine.focus();
    }),
    editorCommandBus.subscribe('editor:outdent', () => {
      const engine = getEditorEngineOrNoop();
      engine.outdent();
      engine.focus();
    }),
    editorCommandBus.subscribe('editor:toggle-comment', () => {
      const engine = getEditorEngineOrNoop();
      engine.toggleComment?.();
      engine.focus();
    }),
    editorCommandBus.subscribe('editor:delete-selection', () => {
      const engine = getEditorEngineOrNoop();
      engine.insertText('');
      engine.focus();
    }),
    editorCommandBus.subscribe('editor:format', (cmd) => {
      getEditorEngineOrNoop().format(cmd.format);
    }),
    editorCommandBus.subscribe('editor:jump-to-line', (cmd) => {
      getEditorEngineOrNoop().jumpToLine(
        cmd.line,
        cmd.highlight,
        cmd.column,
        cmd.length,
      );
    }),
    editorCommandBus.subscribe('editor:scroll-to-line', (cmd) => {
      getEditorEngineOrNoop().scrollToLine?.(cmd.line, cmd.smooth);
    }),
    editorCommandBus.subscribe('editor:find', () => {
      getEditorEngineOrNoop().openFind();
    }),
    editorCommandBus.subscribe('editor:insert-citation', (cmd) => {
      if (cmd.bibKey && !cmd.textInserted) {
        getEditorEngineOrNoop().insertText(`\\cite{${cmd.bibKey}}`);
      }
    }),
    editorCommandBus.subscribe('editor:visual-command', (cmd) => {
      const engine = getEditorEngineOrNoop();
      const strategy = VISUAL_COMMAND_STRATEGIES[cmd.command];
      if (strategy) {
        strategy(engine, cmd);
      } else if (cmd.contentHtml) {
        engine.insertText(cmd.contentHtml);
      }
    })
  );
}

// Initial binding
registerDefaultBridges();
