/**
 * editor-tab-pool.domain.ts
 *
 * Production-grade Tri-State Editor Tab Pool & Tab Governance Domain (1:1 Reader Architecture Parity).
 * Backed by a Doubly Linked List and Hash Map for O(1) MRU access, update, and eviction:
 * - State 1 (Active): Mounted CodeMirrorView(s) (1 primary, or 2 in split pane) + live Yjs binding.
 * - State 2 (Warm Standby): Unmounted from DOM (0 DOM nodes), retains deduplicated serialized EditorState
 *   + undo history + fold state bounded by both tab count AND `MAX_WARM_EDITOR_POOL_BYTES` (8 MB).
 * - State 3 (Hibernated): Evicted from warmEditorStatePool, retains lightweight metadata + LRU text/IndexedDB.
 */

import {
  EDITOR_LIMITS,
  isMainTexTabOrFile,
} from '@/features/editor/domain/constants/editor.constants';
import {
  normalizeVirtualPath,
  splitVirtualPath,
} from '@/features/editor/domain/document/document-naming';
import { resolveHardwareBudget } from '@/shared/lib/memory-governor';

export interface WorkspaceTab {
  readonly id: string;
  readonly title: string;
  readonly path?: string;
  readonly fileUrl?: string;
  readonly isDirty?: boolean;
  readonly isPinned?: boolean;
  readonly isPreview?: boolean;
  readonly isRoot?: boolean;
  readonly lastAccessedAt?: number;
}

export type EditorTab = WorkspaceTab;

export const MAX_EDITOR_TABS = EDITOR_LIMITS.MAX_EDITOR_TABS;
export const MAX_PERSISTED_EDITOR_PAGES = EDITOR_LIMITS.MAX_PERSISTED_EDITOR_PAGES;
export const MAX_WARM_EDITOR_POOL_BYTES = 8 * 1024 * 1024; // 8 MB ceiling
const DEFAULT_WARM_EDITOR_TAB_CAPACITY = 5;

function calculateAdaptiveEditorTabPoolCapacity(deviceMemoryGb?: number): number {
  return resolveHardwareBudget(deviceMemoryGb).warmTabPoolCapacity;
}

function isWarmSnapshot(val: unknown): val is WarmEditorStateSnapshot {
  return (
    val !== null &&
    typeof val === 'object' &&
    'fileId' in val &&
    'content' in val &&
    typeof (val as { content?: unknown }).content === 'string'
  );
}

class LruEditorNode<T> {
  key: string;
  value: T;
  byteSize: number;
  prev: LruEditorNode<T> | null = null;
  next: LruEditorNode<T> | null = null;

  constructor(key: string, value: T, byteSize: number) {
    this.key = key;
    this.value = value;
    this.byteSize = byteSize;
  }
}

export interface WarmFoldRange {
  from: number;
  to: number;
}

export interface WarmEditorStateSnapshot {
  fileId: string;
  content: string;
  stateJson: unknown;
  foldedRanges: WarmFoldRange[];
  savedAt: number;
  estimatedBytes?: number;
}

/**
 * Allocation-free recursive byte estimator for serialized CodeMirror history/selection JSON.
 */
export function estimateSerializedValueBytes(value: unknown, maxDepth = 8): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'string') return value.length * 2;
  if (typeof value === 'number' || typeof value === 'boolean') return 8;
  if (maxDepth <= 0) return 32;

  if (Array.isArray(value)) {
    let bytes = 24;
    for (let i = 0; i < value.length; i++) {
      bytes += estimateSerializedValueBytes(value[i], maxDepth - 1);
    }
    return bytes;
  }

  if (typeof value === 'object') {
    let bytes = 32;
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      bytes += k.length * 2 + estimateSerializedValueBytes(v, maxDepth - 1);
    }
    return bytes;
  }

  return 16;
}

export function estimateWarmSnapshotBytes(snapshot: {
  fileId?: string;
  content?: string;
  stateJson?: unknown;
  foldedRanges?: readonly WarmFoldRange[];
  estimatedBytes?: number;
}): number {
  if (
    typeof snapshot.estimatedBytes === 'number' &&
    Number.isFinite(snapshot.estimatedBytes) &&
    snapshot.estimatedBytes >= 0
  ) {
    return snapshot.estimatedBytes;
  }
  const contentBytes = (snapshot.content?.length ?? 0) * 2;
  const keyBytes = (snapshot.fileId?.length ?? 0) * 2;
  const foldBytes = (snapshot.foldedRanges?.length ?? 0) * 16;
  const jsonBytes = estimateSerializedValueBytes(snapshot.stateJson);
  return 64 + keyBytes + contentBytes + foldBytes + jsonBytes;
}

/**
 * O(1) MRU/LRU Doubly-Linked Pool for Warm CodeMirror EditorState snapshots,
 * enforcing both entry-count capacity AND `maxTotalBytes` (8 MB default).
 */
export class EditorTabPool<T = WarmEditorStateSnapshot> {
  private readonly maxCapacity: number;
  private readonly maxBytes: number;
  private totalBytes = 0;
  private readonly map = new Map<string, LruEditorNode<T>>();
  private head: LruEditorNode<T> | null = null;
  private tail: LruEditorNode<T> | null = null;

  constructor(
    capacity = DEFAULT_WARM_EDITOR_TAB_CAPACITY,
    maxTotalBytes = MAX_WARM_EDITOR_POOL_BYTES,
  ) {
    if (capacity < 1) throw new Error('Capacity must be at least 1');
    this.maxCapacity = capacity;
    this.maxBytes = Math.max(1024, maxTotalBytes);
  }

  get size(): number {
    return this.map.size;
  }

  get capacity(): number {
    return this.maxCapacity;
  }

  get estimatedBytes(): number {
    return this.totalBytes;
  }

  get maxTotalBytes(): number {
    return this.maxBytes;
  }

  private measureEntryBytes(key: string, value: T): number {
    if (isWarmSnapshot(value)) {
      return estimateWarmSnapshotBytes(value);
    }
    return key.length * 2 + estimateSerializedValueBytes(value);
  }

  public get(key: string): T | undefined {
    const node = this.map.get(key);
    if (!node) return undefined;
    this.moveToHead(node);
    return node.value;
  }

  public peek(key: string): T | undefined {
    return this.map.get(key)?.value;
  }

  public has(key: string): boolean {
    return this.map.has(key);
  }

  public delete(key: string): boolean {
    const node = this.map.get(key);
    if (!node) return false;
    this.removeNode(node);
    this.map.delete(key);
    this.totalBytes = Math.max(0, this.totalBytes - node.byteSize);
    return true;
  }

  public clear(): void {
    this.map.clear();
    this.head = null;
    this.tail = null;
    this.totalBytes = 0;
  }

  public put(key: string, value: T, protectedKeys?: Set<string>): string | null {
    const entryBytes = this.measureEntryBytes(key, value);

    // Reject single entries larger than the entire byte budget so giant files never blow RAM
    if (entryBytes > this.maxBytes) {
      this.delete(key);
      return key;
    }

    const existing = this.map.get(key);
    if (existing) {
      this.totalBytes = Math.max(0, this.totalBytes - existing.byteSize) + entryBytes;
      existing.value = value;
      existing.byteSize = entryBytes;
      this.moveToHead(existing);
    } else {
      const newNode = new LruEditorNode(key, value, entryBytes);
      this.map.set(key, newNode);
      this.addToHead(newNode);
      this.totalBytes += entryBytes;
    }

    let lastEvicted: string | null = null;
    while (
      (this.map.size > this.maxCapacity || this.totalBytes > this.maxBytes) &&
      this.map.size > 1
    ) {
      const evicted = this.evictTail(protectedKeys, key);
      if (!evicted) break;
      lastEvicted = evicted;
    }
    return lastEvicted;
  }

  public getKeysMruOrder(): string[] {
    const keys: string[] = [];
    let curr = this.head;
    while (curr) {
      keys.push(curr.key);
      curr = curr.next;
    }
    return keys;
  }

  public getValuesMruOrder(): T[] {
    const values: T[] = [];
    let curr = this.head;
    while (curr) {
      values.push(curr.value);
      curr = curr.next;
    }
    return values;
  }

  private addToHead(node: LruEditorNode<T>): void {
    node.prev = null;
    node.next = this.head;
    if (this.head) {
      this.head.prev = node;
    }
    this.head = node;
    if (!this.tail) {
      this.tail = node;
    }
  }

  private removeNode(node: LruEditorNode<T>): void {
    if (node.prev) {
      node.prev.next = node.next;
    } else {
      this.head = node.next;
    }

    if (node.next) {
      node.next.prev = node.prev;
    } else {
      this.tail = node.prev;
    }
  }

  private moveToHead(node: LruEditorNode<T>): void {
    if (this.head === node) return;
    this.removeNode(node);
    this.addToHead(node);
  }

  private evictTail(protectedKeys?: Set<string>, newlyInsertedKey?: string): string | null {
    let curr = this.tail;
    if (protectedKeys && protectedKeys.size > 0) {
      while (curr && (protectedKeys.has(curr.key) || curr.key === newlyInsertedKey)) {
        curr = curr.prev;
      }
    }
    // Under hard byte-ceiling pressure, fall back to oldest non-inserted node if all were protected
    if (!curr && this.totalBytes > this.maxBytes) {
      curr = this.tail;
      while (curr && curr.key === newlyInsertedKey) {
        curr = curr.prev;
      }
    }
    if (!curr) return null;

    this.removeNode(curr);
    this.map.delete(curr.key);
    this.totalBytes = Math.max(0, this.totalBytes - curr.byteSize);
    return curr.key;
  }
}

export const warmEditorStatePool = new EditorTabPool<WarmEditorStateSnapshot>(
  calculateAdaptiveEditorTabPoolCapacity(),
  MAX_WARM_EDITOR_POOL_BYTES,
);

export interface EnforceMaxEditorTabsOptions {
  maxTabs?: number;
  activeTabId?: string | null;
  secondaryTabId?: string | null;
  rootPageId?: string | null;
  isDirtyFn?: (id: string) => boolean;
}

export function isProtectedRootTab(tab: WorkspaceTab, rootPageId?: string | null): boolean {
  if (tab.isRoot) return true;
  if (rootPageId && (tab.id === rootPageId || tab.id === `${rootPageId}-main`)) return true;
  return Boolean(rootPageId && isMainTexTabOrFile(tab, rootPageId));
}

function isTabProtectedFromEviction(
  tab: WorkspaceTab,
  options: EnforceMaxEditorTabsOptions,
): boolean {
  if (isProtectedRootTab(tab, options.rootPageId)) return true;
  if (options.activeTabId && tab.id === options.activeTabId) return true;
  if (options.secondaryTabId && tab.id === options.secondaryTabId) return true;
  const dirty = Boolean(options.isDirtyFn?.(tab.id)) || Boolean(tab.isDirty);
  return dirty;
}

function pickOldestCandidateIndex(
  tabs: readonly WorkspaceTab[],
  predicate: (tab: WorkspaceTab) => boolean,
): number {
  let bestIdx = -1;
  let bestTimestamp = Infinity;
  for (let i = 0; i < tabs.length; i++) {
    const candidate = tabs[i];
    if (!predicate(candidate)) continue;
    const accessed = candidate.lastAccessedAt ?? 0;
    if (accessed < bestTimestamp) {
      bestTimestamp = accessed;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function enforceMaxEditorTabs(
  tabs: readonly WorkspaceTab[],
  options: EnforceMaxEditorTabsOptions = {},
): WorkspaceTab[] {
  if (options.maxTabs === undefined || !Number.isFinite(options.maxTabs)) {
    return [...tabs];
  }
  const maxTabs = Math.max(1, options.maxTabs);
  if (tabs.length <= maxTabs) return [...tabs];

  const result = [...tabs];
  while (result.length > maxTabs) {
    let evictIdx = pickOldestCandidateIndex(
      result,
      (t) => Boolean(t.isPreview && !t.isPinned) && !isTabProtectedFromEviction(t, options),
    );
    if (evictIdx === -1) {
      evictIdx = pickOldestCandidateIndex(
        result,
        (t) => !isTabProtectedFromEviction(t, options),
      );
    }
    if (evictIdx === -1) break;
    result.splice(evictIdx, 1);
  }

  return result;
}

export function resolveNextActiveEditorTabOnClose(
  tabs: readonly WorkspaceTab[],
  closedTabId: string,
  currentActiveId: string | null | undefined,
  rootPageId?: string | null,
): string | null {
  const nextTabs = tabs.filter((t) => t.id !== closedTabId);
  if (currentActiveId && currentActiveId !== closedTabId) {
    return nextTabs.some((t) => t.id === currentActiveId)
      ? currentActiveId
      : (nextTabs[0]?.id ?? rootPageId ?? null);
  }

  const idx = tabs.findIndex((t) => t.id === closedTabId);
  if (idx !== -1) {
    const rightNeighbor = tabs[idx + 1];
    if (rightNeighbor && rightNeighbor.id !== closedTabId) return rightNeighbor.id;
    const leftNeighbor = tabs[idx - 1];
    if (leftNeighbor && leftNeighbor.id !== closedTabId) return leftNeighbor.id;
  }

  return nextTabs[0]?.id ?? rootPageId ?? null;
}

export interface EditorTabDisplayLabel {
  leafTitle: string;
  disambiguationDir: string | null;
  fullPath: string;
}

export function computeEditorTabDisplayLabels(
  tabs: readonly WorkspaceTab[],
): Map<string, EditorTabDisplayLabel> {
  const parsed = tabs.map((tab) => {
    const rawPath = tab.path || tab.title || tab.id;
    const fullPath = normalizeVirtualPath(rawPath) || tab.title || tab.id;
    const { dir, leaf } = splitVirtualPath(fullPath);
    const leafTitle = leaf || tab.title || fullPath;
    return {
      tab,
      fullPath,
      leafTitle,
      parentDir: dir,
    };
  });

  const leafCounts = new Map<string, number>();
  for (const item of parsed) {
    const key = item.leafTitle.toLowerCase();
    leafCounts.set(key, (leafCounts.get(key) ?? 0) + 1);
  }

  const labels = new Map<string, EditorTabDisplayLabel>();
  for (const item of parsed) {
    const count = leafCounts.get(item.leafTitle.toLowerCase()) ?? 0;
    labels.set(item.tab.id, {
      leafTitle: item.leafTitle,
      disambiguationDir: count > 1 ? (item.parentDir || '/') : null,
      fullPath: item.fullPath,
    });
  }

  return labels;
}

export const MAX_DELETED_DOC_TOMBSTONES = 500;
export const DELETED_DOC_TOMBSTONE_TTL_MS = 10 * 60_000;

/**
 * Pure bounded LRU + TTL tombstone registry preventing evicted/deleted documents
 * from resurrecting in cache or firing 404 autosave storms on disconnect/unmount.
 */
export class DeletedDocTombstoneRegistry {
  private readonly entries = new Map<string, number>();
  private readonly maxEntries: number;
  private readonly ttlMs: number;

  constructor(maxEntries = MAX_DELETED_DOC_TOMBSTONES, ttlMs = DELETED_DOC_TOMBSTONE_TTL_MS) {
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
  }

  public mark(docId: string): void {
    if (!docId) return;
    this.entries.delete(docId);
    this.entries.set(docId, Date.now());
    while (this.entries.size > this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) break;
      this.entries.delete(oldestKey);
    }
  }

  public has(docId: string): boolean {
    if (!docId) return false;
    const recordedAt = this.entries.get(docId);
    if (recordedAt === undefined) return false;
    if (Date.now() - recordedAt > this.ttlMs) {
      this.entries.delete(docId);
      return false;
    }
    return true;
  }

  public unmark(docId: string): void {
    if (docId) this.entries.delete(docId);
  }

  public clear(): void {
    this.entries.clear();
  }
}
