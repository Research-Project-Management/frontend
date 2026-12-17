/**
 * awareness-sync.ts
 *
 * Line-offset indexing, minimal text diffing, binary sync frame helpers,
 * B-tree ExternalLineCoordinateResolver adapter seam, and remote cursor/presence mapping
 * for YjsSocketIOProvider.
 */

import * as Y from 'yjs';
import * as syncProtocol from 'y-protocols/sync';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import { Awareness, removeAwarenessStates } from 'y-protocols/awareness';
import type { Socket } from 'socket.io-client';
import type { IEditorCommandBus } from '@/features/editor/domain/types/ports/command-bus.port';
import { getAuthorColor } from '@/features/editor/domain/collaboration/author-display';
import { shouldRenderRemoteCursor } from '@/features/editor/domain/collaboration/presence-aggregation';
import type { CollaborationPresence } from '../pages/types';

/**
 * GoF Strategy / Adapter seam allowing an attached EditorView B-tree (`doc.lineAt` / `doc.line`)
 * to resolve 1-indexed (line, column) <-> offset in O(log L) time and O(1) space without
 * materializing `yText.toString()` or allocating `lineStarts` arrays on cursor updates.
 */
export interface ExternalLineCoordinateResolver {
  offsetToLineCol(offset: number): { line: number; column: number };
  lineColToOffset(line: number, column: number): number;
  getLength(): number;
}

export interface CollaboratorUser {
  id: string;
  name: string;
  avatar?: string | null;
  color?: string;
  role?: string;
}

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected';

export interface CompileProgressPayload {
  status?: string;
  logs?: string | string[];
}

export interface DocContentUpdatedPayload {
  docId: string;
  content: string;
}

export interface RemoteCursorSelection {
  anchor: { row: number; column: number };
  head: { row: number; column: number };
}

export interface RemoteCursorData {
  row: number;
  column: number;
  selection?: RemoteCursorSelection | null;
}

export interface RemotePresencePayload {
  userId: string;
  socketId?: string;
  name?: string;
  avatar?: string | null;
  color?: string;
  role?: string;
  cursor?: RemoteCursorData | null;
  [key: string]: unknown;
}

export type RemoteCursorPayload = RemotePresencePayload;
export type RemoteUserJoinedPayload = RemotePresencePayload;
export type DocEvictionReason = 'evicted' | 'idle' | 'deleted' | 'access-revoked';

type DocEvictedListener = (docId: string, reason: DocEvictionReason) => void;
const realtimeDocEvictedListeners = new Set<DocEvictedListener>();

export function onRealtimeDocEvicted(listener: DocEvictedListener): () => void {
  realtimeDocEvictedListeners.add(listener);
  return () => {
    realtimeDocEvictedListeners.delete(listener);
  };
}

export function notifyRealtimeDocEvicted(docId: string, reason: DocEvictionReason): void {
  if (!docId) return;
  for (const listener of realtimeDocEvictedListeners) {
    try {
      listener(docId, reason);
    } catch (_err) {
      // Isolate eviction listener errors
    }
  }
}

export interface YjsSocketIOProviderOptions {
  user?: CollaboratorUser;
  baseUrl?: string;
  token?: string;
  getToken?: () => string | undefined;
  initialContent?: string;
  commandBus?: IEditorCommandBus;
  socketFactory?: (url: string, opts: Record<string, unknown>) => Socket;
  onStatusChange?: (status: ConnectionStatus) => void;
  onSynced?: () => void;
  onUpdatesAcked?: (docId: string) => void;
  onEvicted?: (docId: string, reason?: DocEvictionReason) => void;
  onCollaboratorsChange?: (collaborators: CollaborationPresence[]) => void;
  enableCrossTabSync?: boolean;
  enableCrossTabMultiplexing?: boolean;
  broadcastChannelFactory?: (name: string) => BroadcastChannel;
  locksApi?: { request: LockManager['request'] };
}

export function buildLineStartsIndex(text: string): number[] {
  const starts: number[] = [0];
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) starts.push(i + 1);
  }
  return starts;
}

export function getOffsetFromRowCol(
  text: string,
  row: number,
  column: number,
  lineStarts?: number[],
): number {
  if (!text || text.length === 0) return 0;
  const targetLine = Math.max(1, row);
  const targetCol = Math.max(1, column);

  if (lineStarts && lineStarts.length > 0) {
    if (targetLine > lineStarts.length) return text.length;
    const lineIdx = targetLine - 1;
    const lineStartOffset = lineStarts[lineIdx];
    const nextNewline =
      lineIdx + 1 < lineStarts.length ? lineStarts[lineIdx + 1] - 1 : text.length;
    const lineLength = nextNewline - lineStartOffset;
    const colOffset = Math.min(Math.max(0, targetCol - 1), lineLength);
    return Math.min(text.length, lineStartOffset + colOffset);
  }

  let currentLine = 1;
  let lineStartOffset = 0;
  for (let i = 0; i < text.length; i++) {
    if (currentLine === targetLine) break;
    if (text.charCodeAt(i) === 10) {
      currentLine++;
      lineStartOffset = i + 1;
    }
  }
  if (targetLine > currentLine) return text.length;

  let nextNewline = text.indexOf('\n', lineStartOffset);
  if (nextNewline === -1) nextNewline = text.length;
  const lineLength = nextNewline - lineStartOffset;
  const colOffset = Math.min(Math.max(0, targetCol - 1), lineLength);
  return Math.min(text.length, lineStartOffset + colOffset);
}

export function getRowColFromOffset(
  text: string,
  offset: number,
  lineStarts?: number[],
): { row: number; col: number } {
  const safeOffset = Math.max(0, Math.min(text.length, offset));

  if (lineStarts && lineStarts.length > 0) {
    let low = 0;
    let high = lineStarts.length - 1;
    while (low <= high) {
      const mid = (low + high) >>> 1;
      if (lineStarts[mid] <= safeOffset) low = mid + 1;
      else high = mid - 1;
    }
    const lineIdx = Math.max(0, high);
    return { row: lineIdx + 1, col: safeOffset - lineStarts[lineIdx] + 1 };
  }

  let row = 1;
  let lastLineStart = 0;
  for (let i = 0; i < safeOffset; i++) {
    if (text.charCodeAt(i) === 10) {
      row++;
      lastLineStart = i + 1;
    }
  }
  return { row, col: safeOffset - lastLineStart + 1 };
}

/**
 * Computes the minimal single-span replacement turning `currentText` into `nextText`.
 * Fast O(1) identity check followed by O(N) prefix/suffix character trim so external syncs
 * never clobber unchanged regions of a CodeMirror B-tree or Yjs CRDT text.
 */
export function computeMinimalTextChange(
  currentText: string,
  nextText: string,
): { from: number; to: number; insert: string } | null {
  if (currentText === nextText) return null;
  let start = 0;
  const minLen = Math.min(currentText.length, nextText.length);
  while (start < minLen && currentText.charCodeAt(start) === nextText.charCodeAt(start)) {
    start++;
  }
  let endCur = currentText.length;
  let endNext = nextText.length;
  while (
    endCur > start &&
    endNext > start &&
    currentText.charCodeAt(endCur - 1) === nextText.charCodeAt(endNext - 1)
  ) {
    endCur--;
    endNext--;
  }
  return {
    from: start,
    to: endCur,
    insert: nextText.slice(start, endNext),
  };
}

export function applyTextDiff(yText: Y.Text, target: string, origin: unknown = 'local'): boolean {
  const diff = computeMinimalTextChange(yText.toJSON(), target);
  if (!diff) return false;
  const doc = yText.doc;
  const apply = () => {
    if (diff.to > diff.from) yText.delete(diff.from, diff.to - diff.from);
    if (diff.insert.length > 0) yText.insert(diff.from, diff.insert);
  };
  if (doc) doc.transact(apply, origin);
  else apply();
  return true;
}

export function applyBinarySyncFrame(
  data: Uint8Array | ArrayLike<number>,
  targetDoc: Y.Doc,
  socket: Socket | null,
  spaceId: string,
  pageId: string,
  emitStep2Reply: boolean,
): void {
  const rawData = data instanceof Uint8Array ? data : new Uint8Array(data);
  const decoder = decoding.createDecoder(rawData);
  const replyEncoder = encoding.createEncoder();
  while (decoding.hasContent(decoder)) {
    syncProtocol.readSyncMessage(decoder, replyEncoder, targetDoc, 'socket.io');
  }
  if (emitStep2Reply && encoding.length(replyEncoder) > 0) {
    socket?.emit('doc:sync:step2', {
      spaceId,
      docId: pageId,
      data: encoding.toUint8Array(replyEncoder),
    });
  }
}

export function encodeMergedYjsUpdates(updatesToEmit: Uint8Array[]): Uint8Array {
  const mergedUpdate = updatesToEmit.length === 1 ? updatesToEmit[0] : Y.mergeUpdates(updatesToEmit);
  const encoder = encoding.createEncoder();
  syncProtocol.writeUpdate(encoder, mergedUpdate);
  return encoding.toUint8Array(encoder);
}

export function encodeYjsSyncStep1(doc: Y.Doc): Uint8Array {
  const encoder = encoding.createEncoder();
  syncProtocol.writeSyncStep1(encoder, doc);
  return encoding.toUint8Array(encoder);
}

export function extractLocalCursorCoords(params: {
  awareness: Awareness;
  doc: Y.Doc;
  yText: Y.Text;
  text?: string;
  lineStarts?: number[];
  coordinateResolver?: ExternalLineCoordinateResolver | null;
  getIndexedText?: () => { text: string; lineStarts: number[] };
  lastEmittedCoords: { row: number; col: number } | null;
}): {
  nextLastEmittedCoords: { row: number; col: number };
  headRow: number;
  headCol: number;
  selection: RemoteCursorSelection | null;
} | null {
  const {
    awareness,
    doc,
    yText,
    text,
    lineStarts,
    coordinateResolver,
    getIndexedText,
    lastEmittedCoords,
  } = params;
  const localState = awareness.getLocalState();
  if (!localState || !localState.cursor) return null;
  const { anchor, head } = localState.cursor;
  if (!anchor || !head) return null;

  const anchorAbs = Y.createAbsolutePositionFromRelativePosition(anchor, doc);
  const headAbs = Y.createAbsolutePositionFromRelativePosition(head, doc);
  if (!anchorAbs || !headAbs || anchorAbs.type !== yText || headAbs.type !== yText) {
    return null;
  }

  let anchorPos: { row: number; col: number };
  let headPos: { row: number; col: number };
  if (coordinateResolver) {
    const a = coordinateResolver.offsetToLineCol(anchorAbs.index);
    const h = coordinateResolver.offsetToLineCol(headAbs.index);
    anchorPos = { row: a.line, col: a.column };
    headPos = { row: h.line, col: h.column };
  } else {
    const fallback = text !== undefined ? { text, lineStarts } : getIndexedText?.();
    const fallbackText = fallback?.text ?? '';
    const fallbackStarts = fallback?.lineStarts;
    anchorPos = getRowColFromOffset(fallbackText, anchorAbs.index, fallbackStarts);
    headPos = getRowColFromOffset(fallbackText, headAbs.index, fallbackStarts);
  }

  if (
    lastEmittedCoords &&
    lastEmittedCoords.row === headPos.row &&
    lastEmittedCoords.col === headPos.col &&
    anchorAbs.index === headAbs.index
  ) {
    return null;
  }

  const isPoint = anchorAbs.index === headAbs.index;
  return {
    nextLastEmittedCoords: { row: headPos.row, col: headPos.col },
    headRow: headPos.row,
    headCol: headPos.col,
    selection: isPoint
      ? null
      : {
          anchor: { row: anchorPos.row, column: anchorPos.col },
          head: { row: headPos.row, column: headPos.col },
        },
  };
}

export function toCollaborationPresence(
  data: RemotePresencePayload,
  existing?: CollaborationPresence,
): CollaborationPresence {
  return {
    ...existing,
    id: data.socketId || data.userId,
    userId: data.userId,
    socketId: data.socketId ?? existing?.socketId,
    name: data.name || existing?.name || 'Collaborator',
    avatar: data.avatar !== undefined ? data.avatar : existing?.avatar,
    color: data.color || existing?.color || getAuthorColor(data.userId || data.name || 'Collaborator'),
    role: data.role ?? existing?.role,
    cursor: data.cursor
      ? {
          line: data.cursor.row,
          column: data.cursor.column,
          selection: data.cursor.selection
            ? {
                startLineNumber: data.cursor.selection.anchor.row,
                startColumn: data.cursor.selection.anchor.column,
                endLineNumber: data.cursor.selection.head.row,
                endColumn: data.cursor.selection.head.column,
              }
            : undefined,
        }
      : existing?.cursor,
    lastActiveAt: Date.now(),
  };
}

function resolveRemoteClientId(
  key: string,
  localClientId: number,
  socketToClientIdMap: Map<string, number>,
): number {
  let clientId = socketToClientIdMap.get(key);
  if (clientId !== undefined) return clientId;

  let hash = 5381;
  for (let i = 0; i < key.length; i++) {
    hash = ((hash << 5) + hash) + key.charCodeAt(i);
    hash |= 0;
  }
  clientId = Math.abs(hash);
  if (clientId === localClientId || clientId === 0) {
    clientId = localClientId + 1000 + (Math.abs(hash) % 10000);
  }
  socketToClientIdMap.set(key, clientId);
  return clientId;
}

export function applyRemoteCursorAwareness(params: {
  data: RemoteCursorPayload;
  localSocketId?: string;
  localUserId?: string;
  allowSelfSecondaryTabs?: boolean;
  doc: Y.Doc;
  yText: Y.Text;
  awareness: Awareness;
  socketToClientIdMap: Map<string, number>;
  collaboratorsMap: Map<string, CollaborationPresence>;
  text?: string;
  lineStarts?: number[];
  coordinateResolver?: ExternalLineCoordinateResolver | null;
  getIndexedText?: () => { text: string; lineStarts: number[] };
  onCollaboratorsChange?: (collaborators: CollaborationPresence[]) => void;
}): void {
  const {
    data,
    localSocketId,
    localUserId,
    allowSelfSecondaryTabs = false,
    doc,
    yText,
    awareness,
    socketToClientIdMap,
    collaboratorsMap,
    text,
    lineStarts,
    coordinateResolver,
    getIndexedText,
    onCollaboratorsChange,
  } = params;
  if (!data || !data.cursor) return;

  const shouldRender = shouldRenderRemoteCursor({
    cursorUserId: data.userId,
    cursorSocketId: data.socketId,
    currentUserId: localUserId,
    localSocketId,
    allowSelfSecondaryTabs,
  });

  const key = data.socketId || data.userId;
  const existing =
    collaboratorsMap.get(key) ||
    (data.socketId ? collaboratorsMap.get(data.userId) : undefined);
  if (data.socketId && existing && !collaboratorsMap.has(data.socketId)) {
    collaboratorsMap.delete(data.userId);
  }
  const nextPresence = toCollaborationPresence(data, existing);
  const rosterOrMetadataChanged =
    !existing ||
    existing.name !== nextPresence.name ||
    existing.avatar !== nextPresence.avatar ||
    existing.color !== nextPresence.color ||
    existing.role !== nextPresence.role ||
    existing.socketId !== nextPresence.socketId ||
    Boolean(existing.cursor) !== Boolean(nextPresence.cursor);
  collaboratorsMap.set(key, nextPresence);
  if (rosterOrMetadataChanged) {
    onCollaboratorsChange?.(Array.from(collaboratorsMap.values()));
  }

  if (!shouldRender) return;

  const clientId = resolveRemoteClientId(
    data.socketId || data.userId,
    doc.clientID,
    socketToClientIdMap,
  );

  const anchorRow = data.cursor.selection?.anchor?.row ?? data.cursor.row;
  const anchorCol = data.cursor.selection?.anchor?.column ?? data.cursor.column;
  const headRow = data.cursor.selection?.head?.row ?? data.cursor.row;
  const headCol = data.cursor.selection?.head?.column ?? data.cursor.column;

  let anchorOffset: number;
  let headOffset: number;
  if (coordinateResolver) {
    anchorOffset = coordinateResolver.lineColToOffset(anchorRow, anchorCol);
    headOffset = coordinateResolver.lineColToOffset(headRow, headCol);
  } else {
    const fallback = text !== undefined ? { text, lineStarts } : getIndexedText?.();
    const fallbackText = fallback?.text ?? '';
    const fallbackStarts = fallback?.lineStarts;
    anchorOffset = getOffsetFromRowCol(fallbackText, anchorRow, anchorCol, fallbackStarts);
    headOffset = getOffsetFromRowCol(fallbackText, headRow, headCol, fallbackStarts);
  }

  const anchor = Y.createRelativePositionFromTypeIndex(yText, anchorOffset);
  const head = Y.createRelativePositionFromTypeIndex(yText, headOffset);

  const isNew = !awareness.states.has(clientId);
  awareness.states.set(clientId, {
    user: {
      id: data.userId,
      name: data.name || 'Collaborator',
      color: data.color || getAuthorColor(data.userId || data.name || 'Collaborator'),
      avatar: data.avatar,
    },
    cursor: { anchor, head },
  });

  const currentClock = awareness.meta.get(clientId)?.clock || 0;
  awareness.meta.set(clientId, { clock: currentClock + 1, lastUpdated: Date.now() });

  awareness.emit('change', [
    {
      added: isNew ? [clientId] : [],
      updated: isNew ? [] : [clientId],
      removed: [],
    },
    'socket.io',
  ]);
}

export function removeRemoteCollaborator(params: {
  data: { userId?: string; socketId?: string };
  awareness: Awareness;
  socketToClientIdMap: Map<string, number>;
  collaboratorsMap: Map<string, CollaborationPresence>;
  onCollaboratorsChange?: (collaborators: CollaborationPresence[]) => void;
}): void {
  const { data, awareness, socketToClientIdMap, collaboratorsMap, onCollaboratorsChange } = params;
  const removedKeys: string[] = [];
  if (data.socketId) {
    collaboratorsMap.delete(data.socketId);
    removedKeys.push(data.socketId);
  } else if (data.userId) {
    collaboratorsMap.delete(data.userId);
    removedKeys.push(data.userId);
    for (const [k, c] of collaboratorsMap) {
      if (c.userId === data.userId || c.id === data.userId) {
        collaboratorsMap.delete(k);
        removedKeys.push(k);
      }
    }
  }
  const removedClientIds: number[] = [];
  for (const key of removedKeys) {
    const clientId = socketToClientIdMap.get(key);
    if (clientId !== undefined) {
      removedClientIds.push(clientId);
      socketToClientIdMap.delete(key);
    }
  }
  if (removedClientIds.length > 0) {
    removeAwarenessStates(awareness, removedClientIds, 'socket.io');
  }
  onCollaboratorsChange?.(Array.from(collaboratorsMap.values()));
}
