/**
 * detached-preview.bridge.ts
 *
 * Mediator / Adapter Pattern: Encapsulates Cross-Window BroadcastChannel
 * synchronization between the Main Editor Window and the Detached PDF Preview Window.
 *
 * Lazily opens `BroadcastChannel` only when detached preview is active or requested,
 * guards scope checks with shallow `(projectId, pageId)` equality, and disposes cleanly
 * on `resetEditorWorkspace`.
 */

import { logger } from '@/shared/lib/logger';
import {
  buildPageScopeHref,
  resolveEditorScopeFromState,
} from '@/features/editor/core/coordinator/editor-scope';
import { usePageStore } from '@/features/editor/core/store/editor.store';
import { useWorkspaceStore } from '@/features/editor/core/store/workspace.store';
import { editorCommandBus } from '@/features/editor/core/bus/command-bus';
import { getActiveEditorEngine } from '@/features/editor/core/bus/engine-registry';
import { getSyncTexChannelName } from '@/features/editor/domain/constants/editor.constants';
import { useCompileStore } from '@/features/editor/core/store/compile.store';
import { synctexMapRegistry } from '@/features/editor/core/store/synctex-map.registry';
import type { SyncTeXMap } from '@/features/editor/domain/types/compiler.types';

export interface DetachedPreviewNavigationCallbacks {
  onJumpToCode: (payload: {
    fileId?: string;
    filePath?: string;
    line: number;
    column?: number;
    highlight?: 'error' | 'synctex';
  }) => void;
}

export type DetachedPreviewInboundMessage =
  | {
      type: 'synctex:jump-to-code';
      targetId?: string;
      payload: {
        fileId?: string;
        filePath?: string;
        line: number;
        column?: number;
        highlight?: 'error' | 'synctex';
      };
    }
  | { type: 'preview:ready'; targetId?: string }
  | {
      type: 'editor:scroll-to-line';
      targetId?: string;
      payload: { line: number; smooth?: boolean };
    }
  | {
      type: 'preview:window-closed' | 'preview:closed' | 'preview:attached';
      targetId?: string;
    };

function parseDetachedPreviewInboundMessage(raw: unknown): DetachedPreviewInboundMessage | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec: Record<string, unknown> = { ...raw };
  const type = rec.type;
  if (typeof type !== 'string') return null;
  const targetId = typeof rec.targetId === 'string' ? rec.targetId : undefined;
  const payload: Record<string, unknown> | undefined =
    rec.payload && typeof rec.payload === 'object' && !Array.isArray(rec.payload)
      ? { ...rec.payload }
      : undefined;

  switch (type) {
    case 'synctex:jump-to-code':
      if (typeof payload?.line !== 'number') return null;
      return {
        type,
        targetId,
        payload: {
          line: payload.line,
          ...(typeof payload.fileId === 'string' ? { fileId: payload.fileId } : {}),
          ...(typeof payload.filePath === 'string' ? { filePath: payload.filePath } : {}),
          ...(typeof payload.column === 'number' ? { column: payload.column } : {}),
          ...(payload.highlight === 'error' || payload.highlight === 'synctex'
            ? { highlight: payload.highlight }
            : {}),
        },
      };
    case 'preview:ready':
      return { type, targetId };
    case 'editor:scroll-to-line':
      if (typeof payload?.line !== 'number') return null;
      return {
        type,
        targetId,
        payload: {
          line: payload.line,
          ...(typeof payload.smooth === 'boolean' ? { smooth: payload.smooth } : {}),
        },
      };
    case 'preview:window-closed':
    case 'preview:closed':
    case 'preview:attached':
      return { type, targetId };
    default:
      return null;
  }
}

const activePreviewBridges = new Set<DetachedPreviewBridge>();

export function disposeDetachedPreviewBridges(): void {
  for (const bridge of Array.from(activePreviewBridges)) {
    bridge.dispose();
  }
}

export class DetachedPreviewBridge {
  private broadcastChannel: BroadcastChannel | null = null;
  private isCustomChannel = false;
  private currentChannelName: string | null = null;
  private lastScopePairKey: string | null = null;
  private pageStoreUnsub: (() => void) | null = null;
  private workspaceStoreUnsub: (() => void) | null = null;
  private readonly busUnsubscribers: Array<() => void> = [];

  constructor(private readonly callbacks: DetachedPreviewNavigationCallbacks) {
    activePreviewBridges.add(this);
  }

  public getChannel(): BroadcastChannel | null {
    return this.broadcastChannel;
  }

  public setChannel(channel: BroadcastChannel | null): void {
    activePreviewBridges.add(this);
    if (this.broadcastChannel && this.broadcastChannel !== channel && !this.isCustomChannel) {
      try {
        this.broadcastChannel.close();
      } catch (_err) {
        // Ignore close error on replaced BroadcastChannel
      }
    }
    this.broadcastChannel = channel;
    this.isCustomChannel = channel !== null;
    this.currentChannelName = channel?.name ?? null;
    if (this.broadcastChannel) {
      this.attachChannelListeners();
    }
  }

  public resolveActiveTargetId(): string | null {
    const pageStore = usePageStore.getState();
    const scope = resolveEditorScopeFromState(pageStore);
    return pageStore.rootPageId || scope.rootPageId || scope.effectiveScopeId || null;
  }

  private computeScopePairKey(): string {
    const s = usePageStore.getState();
    const proj = s.spaceId || s.projectId || '';
    const page = s.rootPageId || s.currentPage?.id || '';
    return `${proj}::${page}`;
  }

  private shouldMaintainChannel(): boolean {
    if (this.isCustomChannel) return true;
    if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return false;
    return (
      window.location.pathname.includes('/preview') ||
      useWorkspaceStore.getState().isPdfDetached ||
      useCompileStore.getState().isViewerPoppedOut
    );
  }

  public syncScopedChannel(forceOpen = false): void {
    if (
      this.isCustomChannel ||
      typeof window === 'undefined' ||
      !('BroadcastChannel' in window)
    ) {
      return;
    }

    if (!forceOpen && !this.shouldMaintainChannel()) {
      if (this.broadcastChannel) {
        try {
          this.broadcastChannel.close();
        } catch (_err) {
          // Ignore close error on inactive BroadcastChannel
        }
        this.broadcastChannel = null;
        this.currentChannelName = null;
      }
      return;
    }

    const targetName = getSyncTexChannelName(this.resolveActiveTargetId());
    if (this.broadcastChannel && this.currentChannelName === targetName) {
      return;
    }

    if (this.broadcastChannel) {
      try {
        this.broadcastChannel.close();
      } catch (_err) {
        // Ignore close error on already-closed BroadcastChannel
      }
      this.broadcastChannel = null;
    }

    try {
      this.broadcastChannel = new BroadcastChannel(targetName);
      this.currentChannelName = targetName;
      this.attachChannelListeners();
    } catch (err) {
      this.currentChannelName = null;
      logger.warn('[DetachedPreviewBridge] BroadcastChannel initialization failed', { error: err });
    }
  }

  public initChannelIfSupported(): void {
    activePreviewBridges.add(this);
    if (this.shouldMaintainChannel()) {
      this.syncScopedChannel(true);
    }
    if (!this.pageStoreUnsub && typeof window !== 'undefined') {
      this.lastScopePairKey = this.computeScopePairKey();
      this.pageStoreUnsub = usePageStore.subscribe(() => {
        const nextPairKey = this.computeScopePairKey();
        if (nextPairKey === this.lastScopePairKey) return;
        this.lastScopePairKey = nextPairKey;
        if (this.broadcastChannel || this.shouldMaintainChannel()) {
          this.syncScopedChannel();
        }
      });
    }
    if (!this.workspaceStoreUnsub && typeof window !== 'undefined') {
      this.workspaceStoreUnsub = useWorkspaceStore.subscribe(
        (s) => s.isPdfDetached,
        (isDetached) => {
          if (isDetached) {
            this.syncScopedChannel(true);
          } else if (!this.isCustomChannel && !this.shouldMaintainChannel()) {
            this.syncScopedChannel(false);
          }
        },
      );
    }
  }

  public isDetachedPreviewWindow(): boolean {
    if (typeof window === 'undefined') return false;
    return (
      window.location.pathname.includes('/preview') ||
      (useWorkspaceStore.getState().isPdfDetached && !getActiveEditorEngine())
    );
  }

  public postMessage(message: { type: string; payload?: unknown; targetId?: string }): void {
    if (!this.isCustomChannel) {
      if (!this.broadcastChannel && !this.shouldMaintainChannel()) {
        return;
      }
      this.syncScopedChannel(true);
    }
    this.broadcastChannel?.postMessage(message);
  }

  private postCompilerSyncState(synctexOverride?: SyncTeXMap | null, coerceIdleToDone = false): void {
    if (!this.isCustomChannel && !this.broadcastChannel && !this.shouldMaintainChannel()) {
      return;
    }
    const compileState = useCompileStore.getState();
    const synctexMap = synctexOverride ?? synctexMapRegistry.get();
    const compileStatus =
      coerceIdleToDone && compileState.compileStatus === 'idle'
        ? 'done'
        : compileState.compileStatus;
    this.postMessage({
      type: 'compiler:sync-state',
      payload: {
        pdfUrl: compileState.pdfUrl,
        compileStatus,
        lastCompiledAt: compileState.lastCompiledAt?.toISOString() || null,
        logs: compileState.compileLog,
        synctexMap,
      },
    });
  }

  public attachChannelListeners(): void {
    if (!this.broadcastChannel) return;
    this.broadcastChannel.onmessage = (event) => {
      const msg = parseDetachedPreviewInboundMessage(event.data);
      if (!msg) return;
      if (msg.targetId && msg.targetId.length > 0) {
        const activeTarget = this.resolveActiveTargetId();
        if (activeTarget && msg.targetId !== activeTarget) return;
      }

      switch (msg.type) {
        case 'synctex:jump-to-code':
          this.callbacks.onJumpToCode(msg.payload);
          try {
            window.focus?.();
          } catch (err) {
            logger.debug('[DetachedPreviewBridge] Window focus ignored', { err });
          }
          break;
        case 'preview:ready': {
          const compileState = useCompileStore.getState();
          const synctexMap = synctexMapRegistry.get();
          if (compileState.pdfUrl || synctexMap) {
            this.postCompilerSyncState(synctexMap, false);
          }
          break;
        }
        case 'editor:scroll-to-line':
          editorCommandBus.dispatch({
            type: 'editor:scroll-to-line',
            line: msg.payload.line,
            smooth: msg.payload.smooth ?? true,
          });
          break;
        case 'preview:window-closed':
        case 'preview:closed':
        case 'preview:attached':
          useWorkspaceStore?.getState?.()?.setPdfDetached(false);
          useCompileStore?.getState?.()?.setIsViewerPoppedOut(false);
          break;
      }
    };
  }

  public registerCommandBusBridges(): void {
    activePreviewBridges.add(this);
    for (const unsub of this.busUnsubscribers.splice(0)) {
      try {
        unsub();
      } catch (_err) {
        // Ignore cleanup error during command bus bridge re-registration
      }
    }

    this.busUnsubscribers.push(
      editorCommandBus.subscribe('synctex:forward', (cmd) => {
        if (!this.isCustomChannel && !this.broadcastChannel && !this.shouldMaintainChannel()) return;
        const activeDoc = usePageStore.getState().getActiveDocument();
        const activePath = activeDoc?.path || activeDoc?.title;
        this.postMessage({
          type: 'synctex:forward',
          payload: {
            line: cmd.line,
            column: cmd.column,
            filePath: cmd.filePath || activePath,
            fileId: cmd.fileId || activeDoc?.id,
          },
        });
      }),
      editorCommandBus.subscribe('viewer:jump-to-line', (cmd) => {
        this.postMessage({ type: 'viewer:jump-to-line', payload: { line: cmd.line } });
      }),
      editorCommandBus.subscribe('viewer:goto-page', (cmd) => {
        this.postMessage({ type: 'viewer:goto-page', payload: { page: cmd.page } });
      }),
      editorCommandBus.subscribe('sync:editor-scrolled', (cmd) => {
        this.postMessage({
          type: 'sync:editor-scrolled',
          payload: { line: cmd.line, totalLines: cmd.totalLines, fraction: cmd.fraction },
        });
      }),
      editorCommandBus.subscribe('compiler:finished', (cmd) => {
        if (cmd.success) this.postCompilerSyncState(undefined, true);
      }),
      editorCommandBus.subscribe('synctex:map-updated', (cmd) => {
        if (!this.isDetachedPreviewWindow() && cmd.map) {
          this.postCompilerSyncState(cmd.map, true);
        }
      }),
      editorCommandBus.subscribe('preview:detach', (cmd) => {
        const pageStore = usePageStore.getState();
        const routeProjectMatch =
          typeof window !== 'undefined'
            ? window.location.pathname.match(/\/projects\/([^/]+)/)?.[1] ?? null
            : null;
        const routePageMatch =
          typeof window !== 'undefined'
            ? window.location.pathname.match(/\/(?:writing|pages)\/([^/]+)/)?.[1] ?? null
            : null;
        const scope = resolveEditorScopeFromState(pageStore, {
          projectId: cmd.projectId || routeProjectMatch,
          pageId: routePageMatch,
        });
        const pageId = pageStore.rootPageId || scope.rootPageId || routePageMatch || null;
        const projectId = scope.projectId || null;
        const isPersonal = scope.spaceKind === 'personal';
        if (!this.isCustomChannel) {
          this.syncScopedChannel(true);
        }
        let popup: Window | null = null;
        if (typeof window !== 'undefined') {
          if (isPersonal && pageId) {
            popup = window.open(
              buildPageScopeHref(pageId, { spaceKind: 'personal', subpath: 'preview' }),
              '_blank',
            );
          } else if (projectId) {
            popup = window.open(
              buildPageScopeHref(pageId || projectId, {
                spaceKind: 'project',
                projectId,
                subpath: 'preview',
              }),
              '_blank',
            );
          }
        }
        if (popup) {
          useWorkspaceStore.getState().setPdfDetached(true);
          useCompileStore.getState().setIsViewerPoppedOut(true);
        }
      }),
      editorCommandBus.subscribe('preview:attach', () => {
        if (this.broadcastChannel) {
          this.broadcastChannel.postMessage({ type: 'preview:attached' });
        }
        useWorkspaceStore.getState().setPdfDetached(false);
        useCompileStore.getState().setIsViewerPoppedOut(false);
        this.syncScopedChannel(false);
      }),
    );
  }

  public dispose(): void {
    activePreviewBridges.delete(this);
    this.pageStoreUnsub?.();
    this.pageStoreUnsub = null;
    this.workspaceStoreUnsub?.();
    this.workspaceStoreUnsub = null;
    this.lastScopePairKey = null;
    for (const unsub of this.busUnsubscribers.splice(0)) {
      try {
        unsub();
      } catch (_err) {
        // Ignore cleanup error during bridge disposal
      }
    }
    if (this.broadcastChannel) {
      try {
        this.broadcastChannel.close();
      } catch (_err) {
        // Ignore close error on already-closed BroadcastChannel
      }
      this.broadcastChannel = null;
    }
    this.isCustomChannel = false;
    this.currentChannelName = null;
  }
}

export interface DetachedPreviewWindowHandlers {
  onCompilerStateSync: (payload: {
    pdfUrl?: string;
    compileStatus?: 'idle' | 'compiling' | 'success' | 'error';
    logs?: string;
    lastCompiledAt?: string | number | Date;
    synctexMap?: unknown;
  }) => void;
  onAttachRequested?: () => void;
}

/**
 * Connects a popped-out PDF preview window to the main editor's BroadcastChannel.
 * Centralizes all detached-preview BroadcastChannel protocol handling in one file.
 */
export function connectDetachedPreviewWindow(
  targetId: string,
  handlers: DetachedPreviewWindowHandlers,
): () => void {
  if (typeof window === 'undefined' || !('BroadcastChannel' in window)) {
    return () => {};
  }

  const channelName = getSyncTexChannelName(targetId);
  let channel: BroadcastChannel | null = null;
  try {
    channel = new BroadcastChannel(channelName);
    channel.onmessage = (event: MessageEvent<unknown>) => {
      const dataRec: Record<string, unknown> | null =
        event.data && typeof event.data === 'object' && !Array.isArray(event.data)
          ? { ...event.data }
          : null;
      const msgTarget = dataRec?.targetId;
      if (
        typeof msgTarget === 'string' &&
        msgTarget.length > 0 &&
        targetId &&
        msgTarget !== targetId
      ) {
        return;
      }
      const type = dataRec?.type;
      const payload: Record<string, unknown> | null =
        dataRec?.payload && typeof dataRec.payload === 'object' && !Array.isArray(dataRec.payload)
          ? { ...dataRec.payload }
          : null;
      if (type === 'preview:attached') {
        handlers.onAttachRequested?.();
      } else if (type === 'synctex:forward' && typeof payload?.line === 'number') {
        editorCommandBus.dispatch({
          type: 'synctex:forward',
          line: payload.line,
          column: typeof payload.column === 'number' ? payload.column : undefined,
          filePath: typeof payload.filePath === 'string' ? payload.filePath : undefined,
          fileId: typeof payload.fileId === 'string' ? payload.fileId : undefined,
        });
      } else if (type === 'viewer:jump-to-line' && typeof payload?.line === 'number') {
        editorCommandBus.dispatch({
          type: 'viewer:jump-to-line',
          line: payload.line,
        });
      } else if (type === 'viewer:goto-page' && typeof payload?.page === 'number') {
        editorCommandBus.dispatch({
          type: 'viewer:goto-page',
          page: payload.page,
        });
      } else if (type === 'sync:editor-scrolled' && typeof payload?.line === 'number') {
        editorCommandBus.dispatch({
          type: 'sync:editor-scrolled',
          line: payload.line,
          totalLines: typeof payload.totalLines === 'number' ? payload.totalLines : undefined,
          fraction: typeof payload.fraction === 'number' ? payload.fraction : undefined,
        });
      } else if ((type === 'compiler:sync-state' || type === 'compiler:result') && payload) {
        handlers.onCompilerStateSync(payload);
      }
    };

    channel.postMessage({ type: 'preview:ready', ...(targetId ? { targetId } : {}) });
  } catch (err) {
    logger.warn('[DetachedPreview] BroadcastChannel failed to initialize', { error: err });
  }

  const unsubScroll = editorCommandBus.subscribe('editor:scroll-to-line', (cmd) => {
    channel?.postMessage({
      type: 'editor:scroll-to-line',
      ...(targetId ? { targetId } : {}),
      payload: { line: cmd.line, smooth: cmd.smooth },
    });
  });

  const notifyClosed = () => {
    try {
      channel?.postMessage({ type: 'preview:window-closed', ...(targetId ? { targetId } : {}) });
    } catch (_err) {
      // Channel may already be closed
    }
  };
  window.addEventListener('beforeunload', notifyClosed);

  return () => {
    unsubScroll();
    window.removeEventListener('beforeunload', notifyClosed);
    notifyClosed();
    try {
      channel?.close();
    } catch (_err) {
      // Ignore close errors
    }
  };
}
