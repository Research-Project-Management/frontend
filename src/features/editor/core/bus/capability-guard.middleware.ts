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

type DialogCapabilityPolicy = 'read' | 'mutate';
type CommandCapabilityPolicy = 'read' | 'mutate' | 'compile' | 'panel' | 'dialog';

const DIALOG_CAPABILITY_POLICY: Readonly<Record<DialogName, DialogCapabilityPolicy>> = {
  'word-count': 'read',
  'deleted-files': 'read',
  history: 'read',
  'quick-open': 'read',
  shortcuts: 'read',
  'keyboard-shortcuts': 'read',
  'citation-picker': 'mutate',
  'table-wizard': 'mutate',
  'matrix-wizard': 'mutate',
  'equation-generator': 'mutate',
  'figure-wizard': 'mutate',
  'symbol-palette': 'mutate',
  'upload-file': 'mutate',
  'new-file': 'mutate',
  'new-folder': 'mutate',
  'rename-symbol': 'mutate',
  'rename-citation': 'mutate',
  'suggest-edit': 'mutate',
  'add-files': 'mutate',
  'template-gallery': 'mutate',
  'github-sync': 'mutate',
  'project-settings': 'mutate',
};

const COMMAND_CAPABILITY_POLICY: Readonly<
  Record<EditorCommand['type'], CommandCapabilityPolicy>
> = {
  'compiler:trigger': 'compile',
  'sidebar:open-panel': 'panel',
  'dialog:open': 'dialog',
  // Mutating commands (blocked in read-only mode)
  'editor:insert-text': 'mutate',
  'editor:set-content': 'mutate',
  'editor:delete-selection': 'mutate',
  'editor:insert-citation': 'mutate',
  'editor:visual-command': 'mutate',
  'editor:format': 'mutate',
  'editor:undo': 'mutate',
  'editor:redo': 'mutate',
  'editor:indent': 'mutate',
  'editor:outdent': 'mutate',
  'editor:toggle-comment': 'mutate',
  'workspace:create-file': 'mutate',
  'workspace:rename-file': 'mutate',
  'workspace:delete-file': 'mutate',
  'workspace:set-main-file': 'mutate',
  'ai:apply-fix': 'mutate',
  'ai:propose-diff': 'mutate',
  'ai:accept-diff': 'mutate',
  'ai:reject-diff': 'mutate',
  'review:accept-suggestion': 'mutate',
  'review:reject-suggestion': 'mutate',
  // Read / navigation / lifecycle commands (allowed in read-only mode)
  'editor:jump-to-line': 'read',
  'editor:focus': 'read',
  'editor:select-all': 'read',
  'editor:find': 'read',
  'editor:split': 'read',
  'editor:open-to-side': 'read',
  'editor:close-split': 'read',
  'editor:focus-pane': 'read',
  'editor:swap-panes': 'read',
  'editor:lint-project': 'read',
  'editor:error-stepped': 'read',
  'editor:review-event': 'read',
  'editor:scroll-to-line': 'read',
  'collab:presence-update': 'read',
  'compiler:started': 'read',
  'compiler:progress': 'read',
  'compiler:finished': 'read',
  'compiler:open-logs': 'read',
  'viewer:goto-page': 'read',
  'viewer:jump-to-line': 'read',
  'sync:editor-scrolled': 'read',
  'viewer:zoom-in': 'read',
  'viewer:zoom-out': 'read',
  'viewer:fit-width': 'read',
  'viewer:fit-height': 'read',
  'viewer:find': 'read',
  'viewer:find-next': 'read',
  'viewer:find-prev': 'read',
  'preview:detach': 'read',
  'preview:attach': 'read',
  'sidebar:toggle-panel': 'read',
  'sidebar:open-ai-panel': 'read',
  'sidebar:toggle-ai-panel': 'read',
  'dialog:close': 'read',
  'synctex:forward': 'read',
  'synctex:backward': 'read',
  'synctex:map-updated': 'read',
  'document:content-updated': 'read',
  'document:persisted': 'read',
  'filetree:updated': 'read',
  'workspace:open-file': 'read',
  'workspace:reset': 'read',
  'navigation:open-tab': 'read',
  'navigation:pin-tab': 'read',
  'navigation:close-tab': 'read',
  'navigation:close-other-tabs': 'read',
  'navigation:close-tabs-to-right': 'read',
  'navigation:close-saved-tabs': 'read',
  'navigation:jump-to-line': 'read',
  'navigation:next-error': 'read',
  'navigation:prev-error': 'read',
  'ai:diff-resolved': 'read',
  'review:navigate-to-comment': 'read',
  'review:navigate-to-change': 'read',
  'review:create-comment': 'read',
  'history:open': 'read',
  'history:open-modal': 'read',
  'diagnostics:clear': 'read',
  'diagnostics:rename-path': 'read',
  'diagnostics:remove-path': 'read',
};

export function evaluateCommandCapability(
  command: EditorCommand,
  capability: EffectiveSessionMode,
): CapabilityCommandDecision {
  const policy = COMMAND_CAPABILITY_POLICY[command.type];
  switch (policy) {
    case 'compile':
      return capability.canCompile
        ? { action: 'allow', command }
        : { action: 'block', reason: 'compile-forbidden' };
    case 'panel':
      if (
        isEffectiveSessionReadOnly(capability) &&
        command.type === 'sidebar:open-panel' &&
        command.showReplace === true
      ) {
        return {
          action: 'transform',
          command: { ...command, showReplace: false },
        };
      }
      return { action: 'allow', command };
    case 'dialog':
      if (
        isEffectiveSessionReadOnly(capability) &&
        command.type === 'dialog:open' &&
        DIALOG_CAPABILITY_POLICY[command.dialog] === 'mutate'
      ) {
        return { action: 'block', reason: 'read-only' };
      }
      return { action: 'allow', command };
    case 'mutate':
      return isEffectiveSessionReadOnly(capability)
        ? { action: 'block', reason: 'read-only' }
        : { action: 'allow', command };
    case 'read':
      return { action: 'allow', command };
    default:
      return assertNever(policy);
  }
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
        case 'block': {
          options.onBlocked?.(command, decision.reason);
          const empty: unknown = undefined;
          assertBlockedResult(empty, next);
          return empty;
        }
        default:
          return assertNever(decision);
      }
    },
  };
}

function assertBlockedResult<R>(
  _val: unknown,
  _next: (cmd: EditorCommand) => Promise<R>,
): asserts _val is R {}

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
