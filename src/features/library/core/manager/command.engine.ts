'use client';

import { create } from 'zustand';
import { toast } from 'sonner';

let draftCacheClearHandler: (groupKey?: string) => void = () => {};

export function registerDraftCacheClearHandler(
  handler: (groupKey?: string) => void,
): () => void {
  draftCacheClearHandler = handler;
  return () => {
    if (draftCacheClearHandler === handler) {
      draftCacheClearHandler = () => {};
    }
  };
}

export function invokeDraftCacheClear(groupKey?: string): void {
  draftCacheClearHandler(groupKey);
}

export const noteIdRemapRegistry = new Map<string, string>();
export const noteVersionRemapRegistry = new Map<string, number>();

export interface LibraryCommand<TResult = unknown> {
  readonly id: string;
  readonly description: string;
  readonly timestamp: number;
  execute(): Promise<TResult>;
  undo(): Promise<void>;
  redo?(): Promise<TResult>;
}

export type CommandEntry<TResult = unknown> = LibraryCommand<TResult>;

export function defineLibraryCommand<TResult = void>(
  prefix: string,
  description: string,
  execute: () => Promise<TResult>,
  undo: () => Promise<void>,
  redo?: () => Promise<TResult>,
): LibraryCommand<TResult> {
  return {
    id: `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    description,
    timestamp: Date.now(),
    execute,
    undo,
    ...(redo ? { redo } : {}),
  };
}

interface LibraryCommandState {
  undoStack: LibraryCommand[];
  redoStack: LibraryCommand[];
  isExecuting: boolean;
  isUndoing: boolean;
  epoch: number;
  currentSpaceId: string | null;
}

interface LibraryCommandActions {
  executeCommand: <T>(command: LibraryCommand<T>, options?: { silentToast?: boolean }) => Promise<T>;
  pushExecutedCommand: <T>(command: LibraryCommand<T>, options?: { silentToast?: boolean }) => void;
  undo: (expectedCommandId?: string) => Promise<boolean>;
  redo: (expectedCommandId?: string) => Promise<boolean>;
  clearHistory: () => void;
  setScope: (spaceId?: string | null) => void;
}

const MAX_HISTORY_LENGTH = 30;
let activeExecutionsCount = 0;

function resolveCommandToastId(id: string): string {
  if (id.startsWith('trash-')) return 'item-delete';
  if (id.startsWith('restore-')) return 'item-restore';
  if (id.startsWith('star-')) return 'item-star-toggle';
  if (id.startsWith('detach-')) return 'batch-detach-items';
  if (id.startsWith('merge-')) return 'library-merge';
  if (id.startsWith('note-')) return 'note-mutation-toast';
  if (id.startsWith('convert-type-')) return 'type-conversion';
  if (id.startsWith('meta-')) return 'item-update';
  return `cmd-${id}`;
}

export const useLibraryCommandStore = create<LibraryCommandState & LibraryCommandActions>((set, get) => ({
  undoStack: [], redoStack: [], isExecuting: false, isUndoing: false, epoch: 0, currentSpaceId: null,

  executeCommand: async <T>(command: LibraryCommand<T>, options: { silentToast?: boolean } = {}): Promise<T> => {
    const ensuredCommand: LibraryCommand<T> = {
      ...command,
      id: command.id || `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: command.timestamp || Date.now(),
    };
    activeExecutionsCount += 1;
    set({ isExecuting: true });
    const startEpoch = get().epoch;
    try {
      const result = await ensuredCommand.execute();
      activeExecutionsCount = Math.max(0, activeExecutionsCount - 1);
      const stillExecuting = activeExecutionsCount > 0;
      if (get().epoch !== startEpoch) {
        set({ isExecuting: stillExecuting });
        return result;
      }
      const executedWithNow: LibraryCommand<T> = { ...ensuredCommand, timestamp: Date.now() };
      set((s) => ({
        undoStack: [executedWithNow, ...s.undoStack.filter((c) => c.id !== executedWithNow.id).slice(0, MAX_HISTORY_LENGTH - 1)],
        redoStack: [], isExecuting: stillExecuting,
      }));
      if (!options.silentToast) {
        toast.success(executedWithNow.description, {
          id: resolveCommandToastId(executedWithNow.id),
          action: { label: 'Undo', onClick: () => { void get().undo(executedWithNow.id); } },
        });
      }
      return result;
    } catch (err: unknown) {
      activeExecutionsCount = Math.max(0, activeExecutionsCount - 1);
      set({ isExecuting: activeExecutionsCount > 0 });
      toast.error(`Operation failed: ${err instanceof Error ? err.message : 'Operation failed'}`, { id: `cmd-err-${ensuredCommand.id}` });
      throw err;
    }
  },

  pushExecutedCommand: <T>(command: LibraryCommand<T>, options: { silentToast?: boolean } = {}): void => {
    const ensuredCommand: LibraryCommand<T> = {
      ...command,
      id: command.id || `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: command.timestamp || Date.now(),
    };
    set((s) => ({
      undoStack: [ensuredCommand, ...s.undoStack.filter((c) => c.id !== ensuredCommand.id).slice(0, MAX_HISTORY_LENGTH - 1)],
      redoStack: [],
    }));
    if (!options.silentToast) {
      toast.success(ensuredCommand.description, {
        id: resolveCommandToastId(ensuredCommand.id),
        action: { label: 'Undo', onClick: () => { void get().undo(ensuredCommand.id); } },
      });
    }
  },

  undo: async (expectedCommandId?: string): Promise<boolean> => {
    const { undoStack, isUndoing, isExecuting } = get();
    if (undoStack.length === 0 || isUndoing || isExecuting) return false;
    const commandToUndo = undoStack[0];
    if (!commandToUndo || (expectedCommandId && commandToUndo.id !== expectedCommandId)) return false;
    const startEpoch = get().epoch;
    set({ isUndoing: true });
    try {
      await commandToUndo.undo();
      if (get().epoch !== startEpoch) { set({ isUndoing: false }); return false; }
      const undoneEntry: LibraryCommand = { ...commandToUndo, timestamp: Date.now() };
      set((s) => ({
        undoStack: s.undoStack.filter((c) => c.id !== commandToUndo.id),
        redoStack: [undoneEntry, ...s.redoStack.slice(0, MAX_HISTORY_LENGTH - 1)],
        isUndoing: false,
      }));
      toast.info(`Undone: ${commandToUndo.description}`, { id: resolveCommandToastId(commandToUndo.id) });
      return true;
    } catch (err: unknown) {
      set({ isUndoing: false });
      toast.error(`Undo failed: ${err instanceof Error ? err.message : 'Undo failed'}`);
      return false;
    }
  },

  redo: async (expectedCommandId?: string): Promise<boolean> => {
    const { redoStack, isExecuting, isUndoing } = get();
    if (redoStack.length === 0 || isExecuting || isUndoing) return false;
    const commandToRedo = redoStack[0];
    if (!commandToRedo || (expectedCommandId && commandToRedo.id !== expectedCommandId)) return false;
    const startEpoch = get().epoch;
    activeExecutionsCount += 1;
    set({ isExecuting: true });
    try {
      if (commandToRedo.redo) await commandToRedo.redo();
      else await commandToRedo.execute();
      if (get().epoch !== startEpoch) {
        activeExecutionsCount = Math.max(0, activeExecutionsCount - 1);
        set({ isExecuting: activeExecutionsCount > 0 });
        return false;
      }
      activeExecutionsCount = Math.max(0, activeExecutionsCount - 1);
      const redoneEntry: LibraryCommand = { ...commandToRedo, timestamp: Date.now() };
      set((s) => ({
        redoStack: s.redoStack.filter((c) => c.id !== commandToRedo.id),
        undoStack: [redoneEntry, ...s.undoStack.slice(0, MAX_HISTORY_LENGTH - 1)],
        isExecuting: activeExecutionsCount > 0,
      }));
      toast.success(`Redone: ${commandToRedo.description}`, { id: resolveCommandToastId(commandToRedo.id) });
      return true;
    } catch (err: unknown) {
      activeExecutionsCount = Math.max(0, activeExecutionsCount - 1);
      set({ isExecuting: activeExecutionsCount > 0 });
      toast.error(`Redo failed: ${err instanceof Error ? err.message : 'Redo failed'}`);
      return false;
    }
  },

  clearHistory: () => {
    activeExecutionsCount = 0;
    noteIdRemapRegistry.clear();
    noteVersionRemapRegistry.clear();
    draftCacheClearHandler();
    set((s) => ({ undoStack: [], redoStack: [], isExecuting: false, isUndoing: false, epoch: s.epoch + 1 }));
  },

  setScope: (spaceId?: string | null) => {
    const normalized = spaceId || 'user';
    if (get().currentSpaceId && get().currentSpaceId !== normalized) {
      get().clearHistory();
    }
    set({ currentSpaceId: normalized });
  },
}));

export interface ContextualUndoRedoSource {
  readonly latestUndoTimestamp: number;
  readonly latestRedoTimestamp: number;
  undo: () => Promise<void> | void;
  redo: () => Promise<void> | void;
}

export function dispatchContextualOrCommandUndo(
  contextualSource?: ContextualUndoRedoSource | null,
): boolean {
  const cmdState = useLibraryCommandStore.getState();
  const topCmdUndo = cmdState.undoStack[0];
  const ctxTs = contextualSource?.latestUndoTimestamp ?? 0;
  const cmdTs = topCmdUndo?.timestamp ?? 0;
  if (ctxTs <= 0 && !topCmdUndo) return false;
  if (ctxTs > 0 && (!topCmdUndo || ctxTs >= cmdTs)) {
    void contextualSource!.undo();
    return true;
  }
  if (topCmdUndo) {
    void cmdState.undo();
    return true;
  }
  return false;
}

export function dispatchContextualOrCommandRedo(
  contextualSource?: ContextualUndoRedoSource | null,
): boolean {
  const cmdState = useLibraryCommandStore.getState();
  const topCmdRedo = cmdState.redoStack[0];
  const ctxTs = contextualSource?.latestRedoTimestamp ?? 0;
  const cmdTs = topCmdRedo?.timestamp ?? 0;
  if (ctxTs <= 0 && !topCmdRedo) return false;
  if (ctxTs > 0 && (!topCmdRedo || ctxTs >= cmdTs)) {
    void contextualSource!.redo();
    return true;
  }
  if (topCmdRedo) {
    void cmdState.redo();
    return true;
  }
  return false;
}

