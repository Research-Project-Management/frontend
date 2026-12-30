import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { renderHook, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fromPartial } from '@total-typescript/shoehorn';
import * as Y from 'yjs';
import * as syncProtocol from 'y-protocols/sync';
import * as encoding from 'lib0/encoding';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import type { Socket } from 'socket.io-client';

import {
  deriveConstrainedLegacyFlags,
  deriveServerPermissionGrant,
  resolveEffectiveSessionMode,
  type ServerPermissionGrant,
  type UserModeIntent,
} from '@/features/editor/domain/permissions/editing-capability.policy';
import {
  createCapabilityGuardMiddleware,
  evaluateCommandCapability,
} from '@/features/editor/core/bus/capability-guard.middleware';
import {
  editorCommandBus,
  registerDefaultBridges,
  setActiveEditorEngine,
  usePageStore,
  useSearchStore,
  useSettingsStore,
} from '@/features/editor/core';
import { transitionEditorSessionMode } from '@/features/editor/core/store/settings.store';
import { usePageActions } from '@/features/editor/core/queries/usePageActions';
import { useSearchActions } from '@/features/editor/subsystems/search/hooks/useSearchActions';
import { compilerCoordinator, type CompilerPort } from '@/features/editor/subsystems/compiler';
import { CodeMirrorEngineAdapter } from '@/features/editor/core/engine/adapters/codemirror.adapter';
import {
  YjsSocketIOProvider,
  SyncSessionMachine,
  OutboxBatcher,
  classifySyncAck,
  canJoinDocRoom,
  canEnqueueLocalDocUpdate,
} from '@/features/editor/sdk/realtime';
import { executeInitiateYjsSync, type ServerRebuildContext } from '@/features/editor/sdk/realtime/server-rebuild';
import { pagesService } from '@/features/editor/sdk/pages.service';

describe('Clusters 1 & 2 — Capability Policy, Command Bus Seam Guard & Realtime Sync FSM', () => {
  const originalCompilerEngine = compilerCoordinator.getCompilerEngine();

  beforeEach(() => {
    vi.restoreAllMocks();
    registerDefaultBridges();
    usePageStore.getState().resetPageState();
    useSettingsStore.getState().syncServerPermissions(null);
    useSettingsStore.getState().setIsLocked(false);
    useSettingsStore.getState().setReviewMode(false);
    useSearchStore.getState().reset();
    setActiveEditorEngine(null);
    compilerCoordinator.setCompilerEngine(originalCompilerEngine);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    compilerCoordinator.setCompilerEngine(originalCompilerEngine);
    setActiveEditorEngine(null);
  });

  describe('1. Pure Capability Policy & Constrained Store Invariants', () => {
    it('guarantees { isLocked: true, reviewMode: true } can never occur across all (grant x intent) pairs', () => {
      const grants: ServerPermissionGrant[] = ['unhydrated', 'revoked', 'viewer', 'editor'];
      const intents: UserModeIntent[] = ['editing', 'reviewing', 'viewing'];

      for (const grant of grants) {
        for (const userModeIntent of intents) {
          const { isLocked, reviewMode, effectiveMode } = deriveConstrainedLegacyFlags({
            grant,
            userModeIntent,
          });
          expect(isLocked && reviewMode).toBe(false);
          if (grant === 'revoked' || grant === 'viewer') {
            expect(effectiveMode.mode).toBe('viewing');
            expect(isLocked).toBe(true);
            expect(reviewMode).toBe(false);
          }
        }
      }

      // Imperative store sequences in both orders
      const store = useSettingsStore.getState();
      store.setReviewMode(true);
      expect(useSettingsStore.getState()).toMatchObject({ isLocked: false, reviewMode: true });
      store.setIsLocked(true);
      expect(useSettingsStore.getState()).toMatchObject({ isLocked: true, reviewMode: false });
      store.setReviewMode(true);
      expect(useSettingsStore.getState()).toMatchObject({ isLocked: true, reviewMode: false });
      store.toggleReviewMode();
      expect(useSettingsStore.getState()).toMatchObject({ isLocked: true, reviewMode: false });
    });

    it('preserves userModeIntent === "viewing" across access:updated(canEdit: true) while enforcing access:revoked', () => {
      const hubListeners = new Map<string, Set<(...args: unknown[]) => void>>();
      const socket = fromPartial<Socket>({
        id: 'sock-1',
        connected: true,
        on(ev: string, fn: (...args: unknown[]) => void) {
          if (!hubListeners.has(ev)) hubListeners.set(ev, new Set());
          hubListeners.get(ev)!.add(fn);
          return socket;
        },
        off() { return socket; },
        removeAllListeners() { hubListeners.clear(); return socket; },
        emit() { return socket; },
        disconnect() { return socket; },
      });

      usePageStore.getState().setWorkspaceContext({
        spaceId: 'sp-1',
        permissions: { role: 'contributor', canEdit: true, canCompile: true },
      });
      transitionEditorSessionMode('viewing');
      expect(useSettingsStore.getState().userModeIntent).toBe('viewing');
      expect(useSettingsStore.getState().isLocked).toBe(true);

      const provider = new YjsSocketIOProvider('sp-1', 'doc-1', undefined, {
        socketFactory: () => socket,
        enableCrossTabSync: false,
      });

      // Server upgrades role to coordinator (canWrite: true) -> must NOT forcibly unlock user viewing intent!
      for (const fn of hubListeners.get('access:updated') ?? []) {
        fn({ spaceId: 'sp-1', role: 'coordinator', canWrite: true });
      }
      expect(usePageStore.getState().permissions?.canEdit).toBe(true);
      expect(useSettingsStore.getState().userModeIntent).toBe('viewing');
      expect(useSettingsStore.getState().isLocked).toBe(true);

      // User explicitly switches to Reviewing, then server revokes/downgrades -> forces viewing & clears reviewMode
      transitionEditorSessionMode('reviewing');
      expect(useSettingsStore.getState()).toMatchObject({ isLocked: false, reviewMode: true });

      for (const fn of hubListeners.get('access:updated') ?? []) {
        fn({ spaceId: 'sp-1', role: 'viewer', canWrite: false });
      }
      expect(useSettingsStore.getState()).toMatchObject({ isLocked: true, reviewMode: false });

      for (const fn of hubListeners.get('access:revoked') ?? []) {
        fn({ spaceId: 'sp-1', reason: 'removed' });
      }
      expect(deriveServerPermissionGrant(usePageStore.getState().permissions)).toBe('revoked');
      expect(useSettingsStore.getState()).toMatchObject({ isLocked: true, reviewMode: false });

      provider.destroy({ skipFlush: true });
    });
  });

  describe('2. Command Bus Capability Middleware, Engine, Search, PageActions & Compiler Guards', () => {
    it('intercepts mutating commands/wizards, strips showReplace, and blocks compiler:trigger when forbidden', async () => {
      usePageStore.getState().setWorkspaceContext({
        spaceId: 'sp-ro',
        permissions: { role: 'viewer', canEdit: false, canCompile: false },
      });

      const observed: unknown[] = [];
      const unsubAll = editorCommandBus.subscribeAll((cmd) => { observed.push(cmd); });

      const blockedCommands = [
        { type: 'editor:insert-text', text: 'hack' },
        { type: 'editor:set-content', content: 'hack' },
        { type: 'editor:delete-selection' },
        { type: 'editor:insert-citation', bibKey: 'k1' },
        { type: 'editor:visual-command', command: 'bold' },
        { type: 'editor:format', format: 'bold' },
        { type: 'dialog:open', dialog: 'citation-picker' },
        { type: 'dialog:open', dialog: 'table-wizard' },
        { type: 'dialog:open', dialog: 'matrix-wizard' },
        { type: 'dialog:open', dialog: 'figure-wizard' },
        { type: 'dialog:open', dialog: 'equation-generator' },
        { type: 'dialog:open', dialog: 'template-gallery' },
        { type: 'dialog:open', dialog: 'symbol-palette' },
        { type: 'compiler:trigger', reason: 'shortcut' },
      ] as const;

      for (const cmd of blockedCommands) {
        editorCommandBus.dispatch(cmd);
      }
      expect(observed).toHaveLength(0);

      // Non-mutating dialog is still allowed
      editorCommandBus.dispatch({ type: 'dialog:open', dialog: 'word-count' });
      expect(observed).toEqual([{ type: 'dialog:open', dialog: 'word-count' }]);

      // sidebar:open-panel strips showReplace: true -> false
      observed.length = 0;
      useSearchStore.getState().setShowReplace(true);
      editorCommandBus.dispatch({ type: 'sidebar:open-panel', panel: 'Search', showReplace: true });
      expect(observed).toEqual([{ type: 'sidebar:open-panel', panel: 'Search', showReplace: false }]);
      expect(useSearchStore.getState().showReplace).toBe(false);

      // execute() is also guarded
      const unregExec = editorCommandBus.registerExecutor('workspace:create-file', async () => 'created');
      expect(await editorCommandBus.execute({ type: 'workspace:create-file', name: 'x.tex' })).toBeUndefined();
      unregExec();
      unsubAll();

      // Pure unit check on evaluateCommandCapability + custom middleware callback
      const blockedReasons: string[] = [];
      const roMode = resolveEffectiveSessionMode({ grant: 'viewer', userModeIntent: 'editing' });
      expect(evaluateCommandCapability({ type: 'compiler:trigger' }, roMode)).toEqual({
        action: 'block',
        reason: 'compile-forbidden',
      });
      const mw = createCapabilityGuardMiddleware({
        getCapability: () => roMode,
        onBlocked: (_cmd, reason) => blockedReasons.push(reason),
      });
      mw.onDispatch?.({ type: 'editor:insert-text', text: 'x' }, () => {});
      expect(blockedReasons).toEqual(['read-only']);
    });

    it('guards CodeMirrorEngineAdapter, useSearchActions, usePageActions, and compilerCoordinator', async () => {
      const host = document.createElement('div');
      document.body.appendChild(host);
      const roView = new EditorView({
        state: EditorState.create({
          doc: 'Alpha Beta',
          selection: { anchor: 0, head: 5 },
          extensions: [EditorState.readOnly.of(true)],
        }),
        parent: host,
      });
      const roAdapter = new CodeMirrorEngineAdapter(roView);
      roAdapter.insertText('REPLACED');
      roAdapter.replaceRange('X', 0, 5);
      roAdapter.wrapSelection('\\textbf{', '}');
      roAdapter.format('bold');
      expect(roAdapter.replaceNext()).toBe(false);
      expect(roAdapter.replaceAll()).toBe(false);
      expect(roAdapter.getContent()).toBe('Alpha Beta');

      // Guard compilerCoordinator when canCompile === false
      usePageStore.getState().setWorkspaceContext({
        spaceId: 'sp-no-compile',
        permissions: { role: 'viewer', canEdit: false, canCompile: false },
      });
      usePageStore.getState().setCurrentPage(fromPartial({ id: 'doc-1', title: 'main.tex', content: 'Hi' }));
      const compileSpy = vi.fn(async () => fromPartial({ success: true }));
      compilerCoordinator.setCompilerEngine(
        fromPartial<CompilerPort>({ compile: compileSpy, cancelInFlightCompile: vi.fn() }),
      );
      expect(await compilerCoordinator.compile()).toBe(false);
      expect(await compilerCoordinator.forceSync('sp-no-compile')).toEqual({ synced: [] });
      expect(compileSpy).not.toHaveBeenCalled();

      // Guard useSearchActions & usePageActions when read-only
      const batchReplaceSpy = vi.spyOn(pagesService.search, 'batchReplace');
      const updateContentSpy = vi.spyOn(pagesService.docs, 'updateContent');
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
      const wrapper = ({ children }: { children: React.ReactNode }) =>
        React.createElement(QueryClientProvider, { client: qc }, children);

      const { result: searchRes } = renderHook(
        () =>
          useSearchActions({
            engine: roAdapter,
            effectiveQuery: 'Alpha',
            replaceText: 'Omega',
            useRegex: false,
            wholeWord: false,
            caseSensitive: false,
            rootProjectId: 'sp-no-compile',
            rootPageId: 'doc-1',
            activeFileId: 'doc-1',
          }),
        { wrapper },
      );

      await act(async () => {
        searchRes.current.handleReplaceAllCurrentFile();
        await searchRes.current.handleReplaceAllEverywhere();
        searchRes.current.handleReplaceSingleMatch('doc-1', 1, 0, 5, 'main.tex');
      });
      expect(batchReplaceSpy).not.toHaveBeenCalled();
      expect(roAdapter.getContent()).toBe('Alpha Beta');

      const { result: pageActionsRes } = renderHook(() => usePageActions(), { wrapper });
      await expect(
        pageActionsRes.current.updateContent.mutateAsync({ pageId: 'doc-1', content: 'Tampered' }),
      ).rejects.toThrow('Document is locked');
      expect(updateContentSpy).not.toHaveBeenCalled();

      roView.destroy();
      host.remove();
    });
  });

  describe('3. SyncSessionMachine, OutboxBatcher & Provider Regression Fixes', () => {
    it('allows re-joining after idle doc:evicted while keeping access:revoked permanently halted', () => {
      const fsm = new SyncSessionMachine();
      fsm.dispatch({ type: 'SOCKET_CONNECTED' });
      fsm.dispatch({ type: 'SYNC_COMPLETED' });

      // 1. Idle eviction -> allows rejoin on reconnect
      fsm.dispatch({ type: 'DOC_EVICTED_IDLE' });
      expect(fsm.state).toMatchObject({ phase: 'evicted', reason: 'idle' });
      expect(canJoinDocRoom(fsm.state)).toBe(true);

      const joinEvents: string[] = [];
      const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
      let connected = true;
      const socket = fromPartial<Socket>({
        id: 'sock-evict',
        get connected() { return connected; },
        on(ev: string, fn: (...args: unknown[]) => void) {
          if (!listeners.has(ev)) listeners.set(ev, new Set());
          listeners.get(ev)!.add(fn);
          return socket;
        },
        off() { return socket; },
        removeAllListeners() { listeners.clear(); return socket; },
        emit(ev: string, _payload?: unknown, ack?: unknown) {
          joinEvents.push(ev);
          if (typeof ack === 'function') (ack as (r: unknown) => void)({ success: true });
          return socket;
        },
        disconnect() { connected = false; return socket; },
      });

      const provider = new YjsSocketIOProvider('sp-1', 'doc-evict', undefined, {
        socketFactory: () => socket,
        enableCrossTabSync: false,
      });

      for (const fn of listeners.get('connect') ?? []) fn();
      expect(joinEvents).toContain('doc:join');
      joinEvents.length = 0;

      // Backend emits cold idle doc:evicted -> reconnect MUST emit doc:join again
      for (const fn of listeners.get('doc:evicted') ?? []) fn({ docId: 'doc-evict' });
      expect(provider.syncState).toMatchObject({ phase: 'evicted', reason: 'idle' });
      expect(provider.isSynced).toBe(false);

      for (const fn of listeners.get('connect') ?? []) fn();
      expect(joinEvents).toContain('doc:join');
      expect(joinEvents).toContain('doc:sync:step1');

      // Backend emits access:revoked -> reconnect MUST NOT emit doc:join
      joinEvents.length = 0;
      for (const fn of listeners.get('access:revoked') ?? []) fn({ spaceId: 'sp-1' });
      expect(provider.syncState).toMatchObject({ phase: 'evicted', reason: 'access-revoked' });
      expect(canJoinDocRoom(provider.syncState)).toBe(false);

      for (const fn of listeners.get('connect') ?? []) fn();
      expect(joinEvents).not.toContain('doc:join');

      provider.destroy({ skipFlush: true });
    });

    it('handles failed step1 without marking synced, tracks in-flight outbox, and resets isSynced on disconnect', () => {
      vi.useFakeTimers();
      const syncedEvents: boolean[] = [];
      const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
      const emittedEvents: string[] = [];
      let step1Attempt = 0;
      const socket = fromPartial<Socket>({
        id: 'sock-step1-retry',
        connected: true,
        on(ev: string, fn: (...args: unknown[]) => void) {
          if (!listeners.has(ev)) listeners.set(ev, new Set());
          listeners.get(ev)!.add(fn);
          return socket;
        },
        off() { return socket; },
        removeAllListeners() { listeners.clear(); return socket; },
        emit(ev: string, _payload?: unknown, ack?: unknown) {
          emittedEvents.push(ev);
          if (typeof ack === 'function') {
            if (ev === 'doc:sync:step1' && step1Attempt++ === 0) {
              (ack as (r: unknown) => void)({ success: false, error: 'TEMP_UNAVAILABLE', retryable: true });
            } else {
              (ack as (r: unknown) => void)({ success: true });
            }
          }
          return socket;
        },
        disconnect() { return socket; },
      });

      const provider = new YjsSocketIOProvider('sp-retry', 'doc-retry', undefined, {
        socketFactory: () => socket,
        enableCrossTabSync: false,
        initialContent: 'Seeded Content',
      });
      provider.subscribeSynced((synced) => syncedEvents.push(synced));

      for (const fn of listeners.get('connect') ?? []) fn();
      expect(provider.isSynced).toBe(false);
      expect(provider.yText.toJSON()).toBe('');

      vi.advanceTimersByTime(500);
      expect(provider.isSynced).toBe(true);
      expect(provider.yText.toJSON()).toBe('Seeded Content');

      for (const fn of listeners.get('disconnect') ?? []) fn();
      expect(provider.isSynced).toBe(false);
      expect(syncedEvents).toEqual([true, false]);
      expect(emittedEvents).toContain('doc:sync:step1');

      // E9: in-flight outbox tracks pendingCount and requeues on disconnect
      const inFlightAcks: Array<(res?: { success?: boolean }) => void> = [];
      const drained = vi.fn();
      const batcher = new OutboxBatcher({
        canFlush: () => true,
        emitBatch: (_payload, onAck) => {
          inFlightAcks.push(onAck);
        },
        onOutboxDrained: drained,
      });
      const u1 = Y.encodeStateAsUpdate(new Y.Doc());
      batcher.enqueue(u1);
      vi.advanceTimersByTime(20);
      expect(batcher.inFlightCount).toBe(1);
      expect(batcher.pendingCount).toBe(1);
      expect(drained).not.toHaveBeenCalled();

      batcher.requeueInFlightOnDisconnect();
      expect(batcher.inFlightCount).toBe(0);
      expect(batcher.pendingCount).toBe(1);

      batcher.flush();
      expect(inFlightAcks).toHaveLength(2);
      inFlightAcks[1]({ success: true });
      expect(drained).toHaveBeenCalledTimes(1);

      batcher.dispose();
      provider.destroy({ skipFlush: true });
    });

    it('ignores local Y.Doc edits when access === "read-only" and halts OutboxBatcher on auth rejection', () => {
      vi.useFakeTimers();
      const fsm = new SyncSessionMachine('read-only');
      expect(canEnqueueLocalDocUpdate(fsm.state)).toBe(false);
      fsm.dispatch({ type: 'LOCAL_DOC_EDITED' });
      expect(fsm.state.hasUnsavedSessionEdits).toBe(false);

      let ackMode: 'transient' | 'auth' | 'ok' = 'transient';
      let sendCalls = 0;
      let rejectedCode: string | null = null;
      const batcher = new OutboxBatcher({
        canFlush: () => true,
        emitBatch: (_payload, onAck) => {
          sendCalls += 1;
          if (ackMode === 'transient') onAck({ success: false, error: 'timeout' });
          else if (ackMode === 'auth') onAck({ success: false, code: 'ROLE_INSUFFICIENT', retryable: false });
          else onAck({ success: true });
        },
        onPermanentAuthRejection: (code) => { rejectedCode = code; },
      });

      const tmpDoc = new Y.Doc();
      const updates: Uint8Array[] = [];
      tmpDoc.on('update', (u: Uint8Array) => updates.push(u));
      tmpDoc.getText('latex').insert(0, 'A');
      tmpDoc.getText('latex').insert(1, 'B');

      batcher.enqueue(updates[0]);
      batcher.enqueue(updates[1]);
      expect(batcher.pendingCount).toBe(2);

      // 20ms coalescing -> transient failure requeues & schedules 500ms backoff
      vi.advanceTimersByTime(20);
      expect(sendCalls).toBe(1);
      expect(batcher.pendingCount).toBe(1);

      // Auth rejection halts permanently and drops queued updates
      ackMode = 'auth';
      vi.advanceTimersByTime(500);
      expect(sendCalls).toBe(2);
      expect(rejectedCode).toBe('ROLE_INSUFFICIENT');
      expect(batcher.isHalted).toBe(true);
      expect(batcher.pendingCount).toBe(0);
      expect(batcher.enqueue(updates[0])).toBe(false);
      expect(classifySyncAck({ success: true }).kind).toBe('ok');

      batcher.dispose();
      tmpDoc.destroy();
    });

    it('wipes stale IndexedDB ONLY AFTER authoritative server step1 rebuild payload succeeds and applies', () => {
      const staleLocalDoc = new Y.Doc();
      staleLocalDoc.getText('latex').insert(0, 'Stale Unmerged Offline Draft');

      const serverDoc = new Y.Doc();
      serverDoc.getText('latex').insert(0, 'Authoritative Restored Page');
      const serverStep1Frame = (() => {
        const enc = encoding.createEncoder();
        syncProtocol.writeSyncStep2(enc, serverDoc, Y.encodeStateVector(new Y.Doc()));
        syncProtocol.writeSyncStep1(enc, serverDoc);
        return encoding.toUint8Array(enc);
      })();

      const callOrder: string[] = [];
      let failRebuildStep1 = true;

      const fakeSocket = fromPartial<Socket>({
        connected: true,
        emit(_ev: string, _payload: unknown, ack?: (res: unknown) => void) {
          if (callOrder.length === 0) {
            callOrder.push('initial-step1');
            ack?.({ success: true, data: serverStep1Frame });
          } else {
            callOrder.push('rebuild-step1');
            if (failRebuildStep1) {
              ack?.({ success: false, error: 'NETWORK_DROP' });
            } else {
              ack?.({ success: true, data: serverStep1Frame });
            }
          }
          return fakeSocket;
        },
      });

      const makeCtx = (): ServerRebuildContext => ({
        spaceId: 'sp-1',
        pageId: 'doc-1',
        getSocket: () => fakeSocket,
        isDestroyed: () => false,
        isResyncInFlight: () => false,
        onRebuildStarted: () => {},
        onRebuildFailed: () => { callOrder.push('rebuild-failed'); },
        getDoc: () => staleLocalDoc,
        getYText: () => staleLocalDoc.getText('latex'),
        getInitialContent: () => undefined,
        hasUnsavedSessionEdits: () => false,
        clearStaleIndexedDb: () => { callOrder.push('clear-idb'); },
        applySyncFrame: (data, targetDoc) => {
          callOrder.push('apply-rebuild-frame');
          const dec = new Uint8Array(data);
          expect(dec.byteLength).toBeGreaterThan(0);
          targetDoc.getText('latex').insert(0, 'Authoritative Restored Page');
        },
        completeRebuild: (freshDoc) => {
          callOrder.push('complete-rebuild');
          freshDoc.destroy();
        },
        flushPendingUpdates: () => true,
        markSynced: () => {},
      });

      // Attempt 1: rebuild step1 fails -> IndexedDB MUST NOT be wiped!
      executeInitiateYjsSync(makeCtx(), false);
      expect(callOrder).toEqual(['initial-step1', 'rebuild-step1', 'rebuild-failed']);
      expect(callOrder).not.toContain('clear-idb');

      // Attempt 2: rebuild step1 succeeds -> apply-rebuild-frame happens BEFORE clear-idb!
      callOrder.length = 0;
      failRebuildStep1 = false;
      executeInitiateYjsSync(makeCtx(), false);
      expect(callOrder).toEqual([
        'initial-step1',
        'rebuild-step1',
        'apply-rebuild-frame',
        'clear-idb',
        'complete-rebuild',
      ]);

      staleLocalDoc.destroy();
      serverDoc.destroy();
    });

    it('does not apply the same authoritative Yjs handshake twice when sync is requested concurrently', () => {
      const clientDoc = new Y.Doc();
      let requestCount = 0;
      let pendingAck: ((response: unknown) => void) | undefined;
      const fakeSocket = fromPartial<Socket>({
        connected: true,
        emit(_event: string, _payload: unknown, ack?: (response: unknown) => void) {
          requestCount += 1;
          pendingAck = ack;
          return fakeSocket;
        },
      });
      let applyCalls = 0;
      let syncInFlight = false;
      const ctx: ServerRebuildContext = {
        spaceId: 'sp-sync-guard',
        pageId: 'doc-sync-guard',
        getSocket: () => fakeSocket,
        isDestroyed: () => false,
        isResyncInFlight: () => false,
        isSyncRequestInFlight: () => syncInFlight,
        onSyncRequestStarted: () => { syncInFlight = true; },
        onSyncRequestFinished: () => { syncInFlight = false; },
        getDoc: () => clientDoc,
        getYText: () => clientDoc.getText('latex'),
        getInitialContent: () => undefined,
        applySyncFrame: (_data, targetDoc) => {
          applyCalls += 1;
          targetDoc.getText('latex').insert(0, 'authoritative content');
        },
        onRebuildStarted: () => {},
        onRebuildFailed: () => {},
        completeRebuild: (freshDoc) => { freshDoc.destroy(); },
        flushPendingUpdates: () => false,
        markSynced: () => {},
      };

      executeInitiateYjsSync(ctx, false);
      executeInitiateYjsSync(ctx, false);
      expect(requestCount).toBe(1);

      pendingAck?.({ success: true, data: { data: [1] } });

      expect(applyCalls).toBe(1);
      clientDoc.destroy();
    });
  });
});
