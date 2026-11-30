import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import React from 'react';
import { fromPartial } from '@total-typescript/shoehorn';
import * as Y from 'yjs';
import * as syncProtocol from 'y-protocols/sync';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { yCollab } from 'y-codemirror.next';
import { QueryClient } from '@tanstack/react-query';
import { Menubar } from '@/shared/components/ui/menubar';
import type { Socket } from 'socket.io-client';

import { YjsSocketIOProvider, applyTextDiff, acquireYjsProvider, clearYjsProviderPool, type RemotePresencePayload } from '@/features/editor/sdk/realtime';
import { createCodeMirrorPreset } from '@/features/editor/core/engine/codemirror/codemirror-preset';
import { createInlineDiffExtension, diffProposalField, executeAcceptDiff, proposeDiffEffect } from '@/features/editor/core/engine/extensions/inline-diff';
import { CodeMirrorEngineAdapter } from '@/features/editor/core/engine/adapters/codemirror.adapter';
import { editorCommandBus, lruDocumentCache, registerEditorEngine, setActiveEditorEngine, unregisterEditorEngine, usePageStore, useSettingsStore } from '@/features/editor/core';
import { hydrateEditorBootstrap } from '@/features/editor/core/queries/bootstrap.queries';
import type { EditorBootstrapResponseDto } from '@/features/editor/sdk/pages.service';
import { resolveEffectiveReadOnly } from '@/features/editor/core/surface/EditorPane';
import { EditingModeDropdown } from '@/features/editor/core/shell/topbar/EditingModeDropdown';
import ViewMenu from '@/features/editor/core/shell/topbar/ViewMenu';
import { aggregateCollaboratorPresences, shouldRenderRemoteCursor } from '@/features/editor/domain/collaboration/presence-aggregation';
import { aiCoordinator } from '@/features/editor/subsystems/ai';
import { LatexDependencyGraph } from '@/features/editor/domain/latex/dependency-graph';
import { parseBibContent, parseBibDocument } from '@/features/editor/domain/latex/bib-parser';
import { runLocalLatexSyntaxLinter } from '@/features/editor/subsystems/diagnostics/model/local-latex-linter';
import { buildSearchRegex } from '@/features/editor/subsystems/search/hooks/useSearchActions';

const DATASET_CANDIDATE = path.resolve(process.cwd(), '../datasets/overleaf/15-org-longitudinal-and-realtime');
const DATASET_15_ROOT = fs.existsSync(DATASET_CANDIDATE) ? DATASET_CANDIDATE : path.resolve(process.cwd(), 'datasets/overleaf/15-org-longitudinal-and-realtime');
const HAS_DATASET = fs.existsSync(DATASET_15_ROOT);
const readText = (rel: string): string => fs.readFileSync(path.join(DATASET_15_ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const readJson = <T>(rel: string): T => JSON.parse(readText(rel)) as T;

interface RosterMember { userId: string; name: string; role: string; canRead: boolean; canWrite: boolean; isAdmin: boolean; devices: Array<{ socketId: string; tabLabel: string }>; }
interface RosterDataset { organization: { id: string; name: string; spaceId: string; rootPageId: string; docs: Record<string, string> }; members: RosterMember[]; }
type AckFn = (res: Record<string, unknown>) => void;
type EventHandler = (...args: unknown[]) => void;

class InMemoryYjsRoomHub {
  private readonly docs = new Map<string, Y.Doc>();
  private readonly accessByUser = new Map<string, { role: string; canRead: boolean; canWrite: boolean }>();
  private readonly sockets = new Map<string, { socketId: string; userId: string; name: string; color: string; connected: boolean; joinedDocs: Set<string>; listeners: Map<string, Set<EventHandler>> }>();

  public setAccess(userId: string, access: { role: string; canRead: boolean; canWrite: boolean }): void { this.accessByUser.set(userId, { ...access }); }
  public getOrCreateDoc(docId: string, seed?: string): Y.Doc {
    let doc = this.docs.get(docId);
    if (!doc) { doc = new Y.Doc(); if (seed) doc.getText('latex').insert(0, seed); this.docs.set(docId, doc); }
    return doc;
  }
  public coldResetDocFromDocstore(docId: string, authoritativeContent: string): void {
    this.docs.get(docId)?.destroy();
    const fresh = new Y.Doc();
    fresh.getText('latex').insert(0, authoritativeContent);
    this.docs.set(docId, fresh);
  }
  public getServerText(docId: string): string { return this.getOrCreateDoc(docId).getText('latex').toString(); }
  public emitToSocket(socketId: string, event: string, payload: unknown): void {
    const entry = this.sockets.get(socketId);
    if (!entry || (!entry.connected && event !== 'connect')) return;
    for (const fn of Array.from(entry.listeners.get(event) ?? [])) fn(payload);
  }

  public createSocket(params: { socketId: string; userId: string; name: string; color?: string }) {
    const listeners = new Map<string, Set<EventHandler>>();
    const state = { socketId: params.socketId, userId: params.userId, name: params.name, color: params.color || '#0969DA', connected: true, joinedDocs: new Set<string>(), listeners };
    this.sockets.set(params.socketId, state);

    const broadcast = (docId: string, event: string, payload: unknown) => {
      for (const peer of this.sockets.values()) {
        if (peer.socketId !== state.socketId && peer.connected && peer.joinedDocs.has(docId)) this.emitToSocket(peer.socketId, event, payload);
      }
    };

    const handleEmit = (event: string, payload: Record<string, unknown>, ack?: AckFn) => {
      if (!state.connected) return;
      const access = this.accessByUser.get(state.userId) ?? { role: 'contributor', canRead: true, canWrite: true };
      const docId = String(payload?.docId || '');
      const spaceId = String(payload?.spaceId || '');

      if (event === 'project:join') return ack?.({ success: access.canRead, access });
      if (event === 'doc:join') {
        if (!access.canRead) return ack?.({ success: false, code: 'ACCESS_DENIED', retryable: false, access });
        state.joinedDocs.add(docId);
        const docPresence: RemotePresencePayload[] = Array.from(this.sockets.values())
          .filter((p) => p.connected && p.joinedDocs.has(docId))
          .map((p) => ({ userId: p.userId, socketId: p.socketId, name: p.name, color: p.color, role: this.accessByUser.get(p.userId)?.role || 'contributor' }));
        broadcast(docId, 'doc:user-joined', { userId: state.userId, socketId: state.socketId, name: state.name, color: state.color, role: access.role });
        return ack?.({ success: true, docPresence, access });
      }
      if (event === 'doc:sync:step1') {
        const serverDoc = this.getOrCreateDoc(docId);
        const dec = decoding.createDecoder(payload.data as Uint8Array);
        const replyEnc = encoding.createEncoder();
        while (decoding.hasContent(dec)) syncProtocol.readSyncMessage(dec, replyEnc, serverDoc, state.socketId);
        syncProtocol.writeSyncStep1(replyEnc, serverDoc);
        return ack?.({ success: true, data: encoding.toUint8Array(replyEnc) });
      }
      if (event === 'doc:sync:step2' || event === 'doc:sync:update') {
        if (!access.canWrite) return ack?.({ success: false, code: 'ROLE_INSUFFICIENT', retryable: false, error: 'ROLE_INSUFFICIENT' });
        const serverDoc = this.getOrCreateDoc(docId);
        let captured: Uint8Array | null = null;
        const onUpdate = (u: Uint8Array) => { captured = captured ? Y.mergeUpdates([captured, u]) : u; };
        serverDoc.on('update', onUpdate);
        try {
          const dec = decoding.createDecoder(payload.data as Uint8Array);
          const dummyEnc = encoding.createEncoder();
          while (decoding.hasContent(dec)) syncProtocol.readSyncMessage(dec, dummyEnc, serverDoc, state.socketId);
        } finally {
          serverDoc.off('update', onUpdate);
        }
        if (captured) {
          const outEnc = encoding.createEncoder();
          syncProtocol.writeUpdate(outEnc, captured);
          broadcast(docId, 'doc:sync:update', { spaceId, docId, data: encoding.toUint8Array(outEnc) });
        }
        return ack?.({ success: true });
      }
      if (event === 'doc:cursor') {
        broadcast(docId, 'doc:cursor', { userId: state.userId, socketId: state.socketId, name: state.name, color: state.color, role: access.role, cursor: payload.cursor });
      }
    };

    const socket = fromPartial<Socket>({
      get id() { return state.socketId; },
      get connected() { return state.connected; },
      on(ev: string, fn: EventHandler) {
        if (!listeners.has(ev)) listeners.set(ev, new Set());
        listeners.get(ev)!.add(fn);
        if (ev === 'connect' && state.connected) queueMicrotask(() => { if (state.connected) fn(); });
        return socket;
      },
      off(ev: string, fn?: EventHandler) {
        if (!fn) listeners.delete(ev);
        else listeners.get(ev)?.delete(fn);
        return socket;
      },
      removeAllListeners() { listeners.clear(); return socket; },
      emit(ev: string, payload?: unknown, ack?: unknown) {
        handleEmit(ev, (payload ?? {}) as Record<string, unknown>, typeof ack === 'function' ? (ack as AckFn) : undefined);
        return socket;
      },
      connect() { state.connected = true; for (const fn of Array.from(listeners.get('connect') ?? [])) fn(); return socket; },
      disconnect() { state.connected = false; state.joinedDocs.clear(); for (const fn of Array.from(listeners.get('disconnect') ?? [])) fn(); return socket; },
    });
    return { socket, disconnectClient: () => socket.disconnect(), reconnectClient: () => socket.connect() };
  }

  public destroy(): void {
    for (const d of this.docs.values()) d.destroy();
    this.docs.clear();
    this.sockets.clear();
  }
}

const flushAsync = async (rounds = 4): Promise<void> => {
  for (let i = 0; i < rounds; i++) await new Promise<void>((r) => setTimeout(r, 5));
};

function loadDirManuscriptFiles(relDir: string): Array<{ id: string; title: string; path: string; content: string }> {
  const absRoot = path.join(DATASET_15_ROOT, relDir);
  const out: Array<{ id: string; title: string; path: string; content: string }> = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(tex|bib)$/i.test(entry.name)) {
        const rel = path.relative(absRoot, full).replace(/\\/g, '/');
        out.push({ id: `doc:${rel}`, title: rel, path: rel, content: fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n') });
      }
    }
  };
  walk(absRoot);
  return out;
}

describe.skipIf(!HAS_DATASET)('Overleaf Real Dataset Harness — Part 3 (Org Lifecycle & Multi-Client Realtime Yjs)', () => {
  let domContainer: HTMLDivElement;
  const cleanupFns: Array<() => void> = [];

  beforeEach(() => {
    if (typeof Range !== 'undefined' && typeof Range.prototype.getClientRects !== 'function') Range.prototype.getClientRects = () => fromPartial<DOMRectList>([]);
    if (typeof Range !== 'undefined' && typeof Range.prototype.getBoundingClientRect !== 'function') {
      Range.prototype.getBoundingClientRect = () => fromPartial<DOMRect>({ top: 0, left: 0, bottom: 0, right: 0, width: 0, height: 0 });
    }
    domContainer = document.createElement('div');
    document.body.appendChild(domContainer);
    lruDocumentCache.clear();
    clearYjsProviderPool({ skipFlush: true });
    usePageStore.getState().resetPageState();
    useSettingsStore.getState().setIsLocked(false);
    useSettingsStore.getState().setReviewMode(false);
    setActiveEditorEngine(null);
  });

  afterEach(() => {
    while (cleanupFns.length > 0) cleanupFns.pop()?.();
    cleanup();
    domContainer.remove();
    clearYjsProviderPool({ skipFlush: true });
  });

  describe('1. Enterprise R&D Lifecycle: 5 Simultaneous CM6 yCollab Clients, RBAC, Stale IDB & AI Guards (org-05)', () => {
    it('converges 5 roles (6 sockets) byte-for-byte in CM6+yCollab, aggregates multi-tab avatars & enforces RBAC locks', async () => {
      const roster = readJson<RosterDataset>('org-05-enterprise-rd-lifecycle/organization-roster-and-rbac.json');
      expect(readJson<{ phases: unknown[] }>('org-05-enterprise-rd-lifecycle/longitudinal-5-phase-timeline.json').phases).toHaveLength(5);

      const hub = new InMemoryYjsRoomHub();
      cleanupFns.push(() => hub.destroy());
      const { spaceId, docs } = roster.organization;
      const methodDocId = docs.methodTex;
      hub.getOrCreateDoc(methodDocId, '\\section{Methodology}\n\\label{sec:method}\nLet $\\mathcal{L}(\\theta)$ denote the variational objective.\n');
      for (const m of roster.members) hub.setAccess(m.userId, { role: m.role, canRead: m.canRead, canWrite: m.canWrite });

      let latestTanCollaborators: Array<{ id: string; userId?: string; socketId?: string; name: string; color: string }> = [];
      const clients: Array<{ member: RosterMember; socketId: string; provider: YjsSocketIOProvider; view: EditorView; disconnectClient: () => void; reconnectClient: () => void }> = [];

      for (const member of roster.members.filter((m) => m.userId !== 'usr-contractor-alex')) {
        for (const dev of member.devices) {
          const { socket, disconnectClient, reconnectClient } = hub.createSocket({ socketId: dev.socketId, userId: member.userId, name: member.name });
          const provider = new YjsSocketIOProvider(spaceId, methodDocId, undefined, {
            user: { id: member.userId, name: member.name, role: member.role },
            socketFactory: () => socket,
            enableCrossTabSync: false,
            enableCrossTabMultiplexing: false,
            onCollaboratorsChange: dev.socketId === 'sock-tan-mac'
              ? (list) => { latestTanCollaborators = list.map((c) => ({ id: c.id, userId: c.userId, socketId: c.socketId, name: c.name, color: c.color || '#0969DA' })); }
              : undefined,
          });
          cleanupFns.push(() => provider.destroy({ skipFlush: true }));
          const effectiveRO = resolveEffectiveReadOnly(false, { canEdit: member.canWrite });
          const viewHost = document.createElement('div');
          domContainer.appendChild(viewHost);
          const view = new EditorView({
            state: EditorState.create({ doc: provider.yText.toString(), extensions: [...createCodeMirrorPreset({ readOnly: effectiveRO, enableSpellCheck: false, enableLinter: false }), yCollab(provider.yText, provider.awareness)] }),
            parent: viewHost,
          });
          cleanupFns.push(() => view.destroy());
          clients.push({ member, socketId: dev.socketId, provider, view, disconnectClient, reconnectClient });
        }
      }

      await flushAsync(6);
      expect(clients).toHaveLength(6); // Owner Tan + Coordinator Linh (x2 sockets) + Minh + Elena + Reviewer David

      const writers = clients.filter((c) => c.member.canWrite);
      const snippets = [
        '\\subsection{Operator Discretization}\n',
        '\\begin{equation} \\|\\nabla u_h\\|_{L^2} \\le C h^2 \\end{equation}\n',
        '% Linh Tab-2 citation \\cite{vaswani2017attention}\n',
        '\\begin{theorem}[Spectral Stability] Convergence holds.\\end{theorem}\n',
        '\\begin{tabular}{lc} GPU & Latency \\\\ A100 & 6.1ms \\end{tabular}\n',
      ];
      for (let round = 0; round < 6; round++) {
        writers.forEach((w, idx) => {
          const len = w.view.state.doc.length;
          const pos = Math.min(len, (round * 13 + idx * 7) % Math.max(1, len));
          w.view.dispatch({ changes: { from: pos, to: pos, insert: `[R${round}:U${idx}] ${snippets[idx]}` } });
        });
        for (const w of writers) w.provider.flushPendingUpdates();
      }
      await flushAsync(6);

      const authoritative = hub.getServerText(methodDocId);
      for (const c of clients) {
        expect(c.provider.yText.toString()).toBe(authoritative);
        expect(c.view.state.doc.toString()).toBe(authoritative);
      }

      for (const c of clients) c.provider.sendCursor(2, 4);
      await flushAsync(3);
      const aggregated = aggregateCollaboratorPresences(latestTanCollaborators.map((c) => ({ ...c, isOnline: true })), 'usr-pi-tan');
      const linhAgg = aggregated.find((u) => u.userId === 'usr-lead-linh');
      expect(linhAgg?.tabCount).toBe(2);
      expect(linhAgg?.socketIds).toEqual(expect.arrayContaining(['sock-linh-desk-leader', 'sock-linh-laptop']));
      expect(shouldRenderRemoteCursor({ cursorUserId: 'usr-lead-linh', cursorSocketId: 'sock-linh-laptop', currentUserId: 'usr-lead-linh', localSocketId: 'sock-linh-desk-leader' })).toBe(false);
      expect(shouldRenderRemoteCursor({ cursorUserId: 'usr-phd-minh', cursorSocketId: 'sock-minh-thinkpad', currentUserId: 'usr-lead-linh', localSocketId: 'sock-linh-desk-leader' })).toBe(true);

      const david = clients.find((c) => c.member.userId === 'usr-rev-david')!;
      expect(david.view.state.readOnly).toBe(true);
      expect(david.view.state.facet(EditorView.editable)).toBe(false);

      useSettingsStore.getState().setIsLocked(false);
      hydrateEditorBootstrap(new QueryClient(), fromPartial<EditorBootstrapResponseDto>({
        serverTimestamp: '2026-11-30T00:00:00Z', degradedBranches: [], tree: [],
        workspace: { spaceId, spaceType: 'project', pageId: roster.organization.rootPageId, rootDocId: methodDocId, mainFilePath: 'main.tex', title: roster.organization.name, permissions: { role: 'reviewer', canEdit: false, canCompile: false } },
        activeDoc: { id: methodDocId, page: { id: methodDocId, title: 'method.tex', content: authoritative } },
      }));
      expect(useSettingsStore.getState().isLocked).toBe(true);
      expect(resolveEffectiveReadOnly(false, usePageStore.getState().permissions)).toBe(true);

      const ui = render(React.createElement(React.Fragment, null, React.createElement(EditingModeDropdown), React.createElement(Menubar, null, React.createElement(ViewMenu))));
      expect(ui.getByLabelText('Editing mode: Viewing')).toBeTruthy();
      ui.unmount();

      const beforeReject = hub.getServerText(methodDocId);
      david.provider.yText.insert(0, 'UNAUTHORIZED_WRITE\n');
      david.provider.flushPendingUpdates();
      await flushAsync(4);
      expect(david.provider.pendingUpdateCount).toBe(0);
      expect(hub.getServerText(methodDocId)).toBe(beforeReject);

      const alexMember = roster.members.find((m) => m.userId === 'usr-contractor-alex')!;
      const alexSock = hub.createSocket({ socketId: alexMember.devices[0].socketId, userId: alexMember.userId, name: alexMember.name });
      let evictedDocId: string | null = null;
      const alexProvider = new YjsSocketIOProvider(spaceId, methodDocId, undefined, {
        user: { id: alexMember.userId, name: alexMember.name, role: 'contributor' },
        socketFactory: () => alexSock.socket,
        enableCrossTabSync: false,
        onEvicted: (docId) => { evictedDocId = docId; },
      });
      cleanupFns.push(() => alexProvider.destroy({ skipFlush: true }));
      await flushAsync(4);

      useSettingsStore.getState().setIsLocked(false);
      hub.setAccess(alexMember.userId, { role: 'reviewer', canRead: true, canWrite: false });
      hub.emitToSocket('sock-alex-ext', 'access:updated', { spaceId, userId: alexMember.userId, role: 'reviewer', canWrite: false });
      expect(useSettingsStore.getState().isLocked).toBe(true);
      expect(usePageStore.getState().permissions?.canEdit).toBe(false);

      alexProvider.yText.insert(0, 'DROPPED_ON_ERROR');
      hub.emitToSocket('sock-alex-ext', 'error', { code: 'ACCESS_DENIED', retryable: false });
      expect(alexProvider.pendingUpdateCount).toBe(0);

      hub.emitToSocket('sock-alex-ext', 'access:revoked', { spaceId, reason: 'contractor_offboarded' });
      expect(evictedDocId).toBe(methodDocId);
      expect(alexProvider.status).toBe('disconnected');
      expect(usePageStore.getState().permissions?.role).toBe('revoked');

      const minh = clients.find((c) => c.member.userId === 'usr-phd-minh')!;
      minh.disconnectClient();
      minh.view.dispatch({ changes: { from: 0, to: 0, insert: '\\newtheorem{proposition}{Proposition}\n' } });
      minh.reconnectClient();
      await flushAsync(6);
      expect(hub.getServerText(methodDocId)).toContain('\\newtheorem{proposition}{Proposition}');
      expect(david.view.state.doc.toString()).toContain('\\newtheorem{proposition}{Proposition}');
    });

    it('prevents stale IndexedDB lineage from duplicating cold-restored manuscript & enforces AI stale/multi-hunk guards', async () => {
      const roster = readJson<RosterDataset>('org-05-enterprise-rd-lifecycle/organization-roster-and-rbac.json');
      const { spaceId, docs } = roster.organization;
      const resultsDocId = docs.resultsTex;
      const ablationDocId = docs.ablationTex;
      const hub = new InMemoryYjsRoomHub();
      cleanupFns.push(() => hub.destroy());

      const staleIdbDoc = new Y.Doc();
      staleIdbDoc.getText('latex').insert(0, '\\section{Ancient Pre-Restore Draft}\nDeleted table from 2 weeks ago.\n');
      const restoredAuthoritative = '\\section{Restored Camera-Ready Results}\nVerified A100 throughput: 6.1 ms.\n';
      hub.coldResetDocFromDocstore(resultsDocId, restoredAuthoritative);

      let docReplacedCount = 0;
      const minhRejoinProvider = new YjsSocketIOProvider(spaceId, resultsDocId, staleIdbDoc, {
        user: { id: 'usr-phd-minh', name: 'Lê Hoàng Minh', role: 'contributor' },
        socketFactory: () => hub.createSocket({ socketId: 'sock-minh-rejoin', userId: 'usr-phd-minh', name: 'Lê Hoàng Minh' }).socket,
        enableCrossTabSync: false,
      });
      minhRejoinProvider.onDocReplaced(() => { docReplacedCount += 1; });
      cleanupFns.push(() => minhRejoinProvider.destroy({ skipFlush: true }));
      await flushAsync(6);

      expect(docReplacedCount).toBe(1);
      expect(minhRejoinProvider.yText.toString()).toBe(restoredAuthoritative);
      expect(minhRejoinProvider.yText.toString()).not.toContain('Ancient Pre-Restore Draft');
      expect(hub.getServerText(resultsDocId)).toBe(restoredAuthoritative);

      const linhProvider = new YjsSocketIOProvider(spaceId, resultsDocId, undefined, {
        user: { id: 'usr-lead-linh', name: 'Dr. Linh', role: 'coordinator' },
        socketFactory: () => hub.createSocket({ socketId: 'sock-linh-ai', userId: 'usr-lead-linh', name: 'Dr. Linh' }).socket,
        enableCrossTabSync: false,
      });
      cleanupFns.push(() => linhProvider.destroy({ skipFlush: true }));
      await flushAsync(4);

      const linhView = new EditorView({ state: EditorState.create({ doc: linhProvider.yText.toString(), extensions: [createInlineDiffExtension(), yCollab(linhProvider.yText, linhProvider.awareness)] }), parent: domContainer });
      const minhLiveView = new EditorView({ state: EditorState.create({ doc: minhRejoinProvider.yText.toString(), extensions: [yCollab(minhRejoinProvider.yText, minhRejoinProvider.awareness)] }), parent: domContainer });
      cleanupFns.push(() => { linhView.destroy(); minhLiveView.destroy(); });

      const line2 = linhView.state.doc.line(2);
      linhView.dispatch({ effects: [proposeDiffEffect.of({ id: 'diff-stale-guard', from: line2.from, to: line2.to, originalText: line2.text, replacementText: 'AI stale rewrite clobbering co-author.', title: 'Refactor', createdAt: Date.now() })] });

      const minhLine2 = minhLiveView.state.doc.line(2);
      minhLiveView.dispatch({ changes: { from: minhLine2.from, to: minhLine2.to, insert: 'Verified H100 & A100 throughput: 3.4 ms / 6.1 ms (co-author update).' } });
      minhRejoinProvider.flushPendingUpdates();
      await flushAsync(4);

      expect(executeAcceptDiff(linhView, 'diff-stale-guard')).toBe(false);
      expect(linhView.state.field(diffProposalField).proposal).toBeNull();
      expect(linhView.state.doc.toString()).toContain('Verified H100 & A100 throughput');
      expect(linhView.state.doc.toString()).not.toContain('AI stale rewrite');

      usePageStore.getState().setActiveDocId(resultsDocId);
      const openedFiles: string[] = [];
      cleanupFns.push(editorCommandBus.subscribe('workspace:open-file', (cmd) => openedFiles.push(cmd.filePath || cmd.fileId)));

      aiCoordinator.clearPendingDiffForFile(ablationDocId);
      aiCoordinator.applyAllPatches([
        { id: 'ab-h1', fileId: ablationDocId, filePath: 'sections/ablation.tex', kind: 'replace', title: 'H1', searchText: '\\section{Ablation}', replaceText: '\\section{Comprehensive Ablation Study}', fromLine: 1, toLine: 1 },
        { id: 'ab-h2', fileId: ablationDocId, filePath: 'sections/ablation.tex', kind: 'replace', title: 'H2', searchText: 'Baseline accuracy: 88.1%.', replaceText: 'Baseline accuracy: 88.1\\% ($\\pm 0.2\\%$).', fromLine: 3, toLine: 3 },
        { id: 'ab-h3', fileId: ablationDocId, filePath: 'sections/ablation.tex', kind: 'replace', title: 'H3', searchText: 'Conclusion placeholder.', replaceText: 'Removing preconditioning degrades convergence by $2.4\\times$.', fromLine: 5, toLine: 5 },
      ]);
      expect(openedFiles).toContain('sections/ablation.tex');
      expect(aiCoordinator.getPendingPatchesForFile(ablationDocId)).toHaveLength(3);

      const ablationInitial = ['\\section{Ablation}', 'We evaluate components.', 'Baseline accuracy: 88.1%.', 'Analysis.', 'Conclusion placeholder.'].join('\n');
      const ablationView = new EditorView({ state: EditorState.create({ doc: ablationInitial, extensions: [createInlineDiffExtension()] }), parent: domContainer });
      const ablationAdapter = new CodeMirrorEngineAdapter(ablationView);
      registerEditorEngine(ablationDocId, ablationAdapter);
      cleanupFns.push(() => { unregisterEditorEngine(ablationDocId, ablationAdapter); ablationView.destroy(); });

      const patchedAblation = ablationAdapter.getContent();
      expect(aiCoordinator.getPendingPatchesForFile(ablationDocId)).toHaveLength(0);
      expect(patchedAblation).toContain('\\section{Comprehensive Ablation Study}');
      expect(patchedAblation).toContain('Baseline accuracy: 88.1\\% ($\\pm 0.2\\%$).');
      expect(patchedAblation).toContain('Removing preconditioning degrades convergence by $2.4\\times$.');

      const warmDocId = docs.preambleTex;
      const warmHandle = acquireYjsProvider(spaceId, warmDocId, { socketFactory: () => hub.createSocket({ socketId: 'sock-warm', userId: 'usr-lead-linh', name: 'Dr. Linh' }).socket, enableCrossTabSync: false });
      cleanupFns.push(() => warmHandle.release());
      await flushAsync(3);
      warmHandle.provider.yText.insert(0, '\\newcommand{\\R}{\\mathbb{R}}');
      lruDocumentCache.registerModel(warmDocId, { content: warmHandle.provider.yText.toString(), filePath: 'preamble.tex', projectId: spaceId });
      expect(aiCoordinator.applyDirect(warmDocId, undefined, '\\newcommand{\\E}{\\mathbb{E}}')).toBe(true);
      expect(warmHandle.provider.yText.toString()).toContain('\\newcommand{\\E}{\\mathbb{E}}');
    });
  });

  describe('2. Multi-Organization Longitudinal Datasets (org-01 AI Lab, org-02 MIT xv6, org-03 HoTT Consortium)', () => {
    it('drives org-01 Attention Is All You Need (1706.03762 v1->v3->v5->v7) through DAG, Linter, Search & live Yjs', () => {
      const versions = readJson<{ 'transformer-1706.03762': { versions: string[] } }>('org-01-ai-research-lab/longitudinal-version-evolution.json')['transformer-1706.03762'].versions;
      expect(versions).toEqual(['1706.03762v1', '1706.03762v3', '1706.03762v5', '1706.03762v7']);

      const yDoc = new Y.Doc();
      cleanupFns.push(() => yDoc.destroy());
      const yText = yDoc.getText('latex');
      const cmView = new EditorView({ state: EditorState.create({ doc: '', extensions: [yCollab(yText, null)] }), parent: domContainer });
      cleanupFns.push(() => cmView.destroy());

      const includeCounts: number[] = [];
      for (const ver of versions) {
        const files = loadDirManuscriptFiles(`org-01-ai-research-lab/transformer-1706.03762/${ver}`);
        const graph = new LatexDependencyGraph();
        expect(graph.buildFromProjectFiles(files).hasCycle).toBe(false);
        expect(graph.inferRootDocument('model_architecture.tex').rootPath).toBe('ms.tex');
        includeCounts.push(graph.getNode('ms.tex')?.includes.length ?? 0);

        const msTex = files.find((f) => f.path === 'ms.tex')!;
        applyTextDiff(yText, msTex.content, `arxiv-${ver}`);
        expect(yText.toString()).toBe(msTex.content);
        expect(cmView.state.doc.toString()).toBe(msTex.content);
        expect(Array.isArray(runLocalLatexSyntaxLinter(msTex.content, 'ms.tex'))).toBe(true);
      }
      expect(includeCounts[1]).toBeGreaterThanOrEqual(includeCounts[0]);

      const attentionRe = buildSearchRegex('Scaled Dot-Product Attention', { useRegex: false, caseSensitive: false, wholeWord: false })!;
      const v7Matches = loadDirManuscriptFiles('org-01-ai-research-lab/transformer-1706.03762/1706.03762v7')
        .reduce((sum, f) => sum + Array.from(f.content.matchAll(attentionRe)).length, 0);
      expect(v7Matches).toBeGreaterThanOrEqual(2);
    });

    it('processes org-02 MIT Systems Group (xv6-riscv-book) BibTeX, DAG & multi-author chapter revisions on Y.Text', () => {
      const gitLog = readJson<{ distinctAuthorsCount: number; chapterTimelines: Record<string, Array<{ authorName: string; savedAs: string }>> }>('org-02-mit-systems-group/org-git-activity-log.json');
      expect(gitLog.distinctAuthorsCount).toBe(6);

      const graph = new LatexDependencyGraph();
      graph.buildFromProjectFiles(loadDirManuscriptFiles('org-02-mit-systems-group/head-manuscript'));
      expect(graph.getNode('book.tex')?.outDegree).toBeGreaterThanOrEqual(10);

      const bibRaw = readText('org-02-mit-systems-group/head-manuscript/book.bib');
      const bibEntries = parseBibContent(bibRaw);
      const bibDoc = parseBibDocument(bibRaw);
      expect(bibEntries.length).toBeGreaterThanOrEqual(8);
      expect(bibEntries.some((e) => e.key === 'unix' && e.author?.includes('Ritchie'))).toBe(true);
      expect(bibDoc.entries.length).toBe(bibEntries.length);

      for (const chapter of ['fs.tex', 'sched.tex']) {
        const yDoc = new Y.Doc();
        const yText = yDoc.getText('latex');
        for (const rev of gitLog.chapterTimelines[chapter]) {
          const revContent = readText(`org-02-mit-systems-group/${rev.savedAs}`);
          applyTextDiff(yText, revContent, rev.authorName);
          expect(yText.toString()).toBe(revContent);
          expect(runLocalLatexSyntaxLinter(revContent, chapter)).toBeDefined();
        }
        yDoc.destroy();
      }
    });

    it('validates org-03 HoTT Math Consortium (30 .tex files across 125 mathematicians) in DAG, Linter & Search', () => {
      const hottLog = readJson<{ distinctAuthorsCount: number; totalCommitsSampled: number }>('org-03-hott-math-consortium/org-git-activity-log.json');
      expect(hottLog.distinctAuthorsCount).toBe(125);
      expect(hottLog.totalCommitsSampled).toBeGreaterThanOrEqual(1400);

      const hottFiles = loadDirManuscriptFiles('org-03-hott-math-consortium/head-manuscript');
      expect(hottFiles).toHaveLength(30);

      const graph = new LatexDependencyGraph();
      expect(graph.buildFromProjectFiles(hottFiles).nodes.size).toBeGreaterThanOrEqual(30);
      expect(graph.getNode('hott-online.tex')?.includes).toContain('main.tex');

      const thmRegex = buildSearchRegex('\\\\begin\\{(?:thm|lem|cor|defn)\\}', { useRegex: true, caseSensitive: true, wholeWord: false })!;
      let totalEnvs = 0;
      let totalChars = 0;
      for (const f of hottFiles) {
        totalChars += f.content.length;
        totalEnvs += Array.from(f.content.matchAll(thmRegex)).length;
        expect(Array.isArray(runLocalLatexSyntaxLinter(f.content, f.path))).toBe(true);
      }
      expect(totalChars).toBeGreaterThan(1_000_000);
      expect(totalEnvs).toBeGreaterThan(250);
    });
  });
});
