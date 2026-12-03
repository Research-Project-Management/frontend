/**
 * capability-guard.middleware.ts
 *
 * GoF Chain of Responsibility Middleware for `editorCommandBus`.
 * Enforces `EffectiveSessionMode` capability rules at the central command bus seam:
 * - Blocks mutating editor, workspace, AI, review, and wizard dialog commands when read-only.
 * - Strips `showReplace: true -> false` on `sidebar:open-panel` when read-only.
 * - Blocks `compiler:trigger` when `canCompile === false`.
 */

import type {
  CommandBusMiddleware,
  DialogName,
  EditorCommand,
  IEditorCommandBus,
} from './command-bus.port';
import {
  assertNever,
  isEffectiveSessionReadOnly,
  type EffectiveSessionMode,
} from '@/features/editor/domain/permissions/editing-capability.policy';
import { resolveCurrentSessionCapability } from '@/features/editor/core/store/editor.store';
import { useSearchStore } from '@/features/editor/core/store/search.store';

export type CapabilityCommandDecision =
  | { readonly action: 'allow'; readonly command: EditorCommand }
  | { readonly action: 'transform'; readonly command: EditorCommand }
  | { readonly action: 'block'; readonly reason: 'read-only' | 'compile-forbidden' };

const MUTATING_DIALOGS: ReadonlySet<DialogName> = new Set<DialogName>([
  'citation-picker',
  'table-wizard',
  'matrix-wizard',
  'figure-wizard',
  'equation-generator',
  'template-gallery',
  'symbol-palette',
  'upload-file',
  'new-file',
  'new-folder',
  'add-files',
  'rename-symbol',
  'rename-citation',
  'github-sync',
  'project-settings',
]);

const MUTATING_COMMAND_TYPES: ReadonlySet<EditorCommand['type']> = new Set<EditorCommand['type']>([
  'editor:insert-text',
  'editor:set-content',
  'editor:delete-selection',
  'editor:insert-citation',
  'editor:visual-command',
  'editor:format',
  'editor:undo',
  'editor:redo',
  'editor:indent',
  'editor:outdent',
  'editor:toggle-comment',
  'workspace:create-file',
  'workspace:rename-file',
  'workspace:delete-file',
  'workspace:set-main-file',
  'ai:apply-fix',
  'ai:propose-diff',
  'ai:accept-diff',
  'review:accept-suggestion',
  'review:reject-suggestion',
]);

export function evaluateCommandCapability(
  command: EditorCommand,
  capability: EffectiveSessionMode,
): CapabilityCommandDecision {
  if (command.type === 'compiler:trigger') {
    if (!capability.canCompile) {
      return { action: 'block', reason: 'compile-forbidden' };
    }
    return { action: 'allow', command };
  }

  const readOnly = isEffectiveSessionReadOnly(capability);
  if (!readOnly) {
    return { action: 'allow', command };
  }

  if (command.type === 'sidebar:open-panel') {
    if (command.showReplace === true) {
      return {
        action: 'transform',
        command: { ...command, showReplace: false },
      };
    }
    return { action: 'allow', command };
  }

  if (command.type === 'dialog:open') {
    if (MUTATING_DIALOGS.has(command.dialog)) {
      return { action: 'block', reason: 'read-only' };
    }
    return { action: 'allow', command };
  }

  if (MUTATING_COMMAND_TYPES.has(command.type)) {
    return { action: 'block', reason: 'read-only' };
  }

  return { action: 'allow', command };
}

export interface CapabilityGuardMiddlewareOptions {
  readonly getCapability?: () => EffectiveSessionMode;
  readonly onBlocked?: (
    command: EditorCommand,
    reason: 'read-only' | 'compile-forbidden',
  ) => void;
  readonly onSearchReplaceStripped?: () => void;
}

export function createCapabilityGuardMiddleware(
  options: CapabilityGuardMiddlewareOptions = {},
): CommandBusMiddleware {
  const getCapability = options.getCapability ?? resolveCurrentSessionCapability;
  const notifyReplaceStripped =
    options.onSearchReplaceStripped ??
    (() => {
      useSearchStore.getState().setShowReplace(false);
    });

  return {
    onDispatch: (command, next) => {
      const decision = evaluateCommandCapability(command, getCapability());
      switch (decision.action) {
        case 'allow':
          next(decision.command);
          return;
        case 'transform':
          notifyReplaceStripped();
          next(decision.command);
          return;
        case 'block':
          options.onBlocked?.(command, decision.reason);
          return;
        default:
          assertNever(decision);
      }
    },
    onExecute: async <R = unknown>(
      command: EditorCommand,
      next: (cmd: EditorCommand) => Promise<R>,
    ): Promise<R> => {
      const decision = evaluateCommandCapability(command, getCapability());
      switch (decision.action) {
        case 'allow':
          return next(decision.command);
        case 'transform':
          notifyReplaceStripped();
          return next(decision.command);
        case 'block':
          options.onBlocked?.(command, decision.reason);
          return undefined as R;
        default:
          return assertNever(decision);
      }
    },
  };
}

const registeredCapabilityUnsubByBus = new WeakMap<IEditorCommandBus, () => void>();

export function registerCapabilityGuardMiddleware(
  bus: IEditorCommandBus,
  options?: CapabilityGuardMiddlewareOptions,
): () => void {
  const prevUnsub = registeredCapabilityUnsubByBus.get(bus);
  if (prevUnsub) {
    prevUnsub();
    registeredCapabilityUnsubByBus.delete(bus);
  }
  const unsub = bus.use(createCapabilityGuardMiddleware(options));
  const detach = () => {
    unsub();
    if (registeredCapabilityUnsubByBus.get(bus) === detach) {
      registeredCapabilityUnsubByBus.delete(bus);
    }
  };
  registeredCapabilityUnsubByBus.set(bus, detach);
  return detach;
}
