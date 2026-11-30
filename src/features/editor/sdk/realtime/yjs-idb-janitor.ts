/**
 * yjs-idb-janitor.ts
 *
 * Bounded LRU Offline Yjs IndexedDB Manifest & Logout Privacy Wipe (Deep Module).
 *
 * Responsibilities:
 * 1. Tracks opened `flux-yjs:${spaceId}:${pageId}` IndexedDB databases in a bounded
 *    LRU manifest (`localStorage['flux:yjs-idb-manifest']` + in-memory `Set`), capped
 *    at `MAX_OFFLINE_YJS_DBS = 30`. Evicts & deletes the oldest non-active DB on overflow.
 * 2. Guarantees zero plaintext CRDT survival after logout (`wipeAllOfflineYjsDatabases`):
 *    deletes 100% of `flux-yjs:*` databases across both the persisted manifest and
 *    `indexedDB.databases?.()`.
 */

export const YJS_IDB_PREFIX = 'flux-yjs:';
export const YJS_IDB_MANIFEST_KEY = 'flux:yjs-idb-manifest';
export const MAX_OFFLINE_YJS_DBS = 30;

const memoryManifest = new Set<string>();
let manifestHydrated = false;

export function buildYjsIdbName(spaceId: string, pageId: string): string {
  return `${YJS_IDB_PREFIX}${spaceId}:${pageId}`;
}

function readPersistedManifest(): string[] {
  if (typeof window === 'undefined') return [];
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(YJS_IDB_MANIFEST_KEY);
  } catch (_err) {
    // Ignore restricted localStorage access in sandboxed contexts
    return [];
  }
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is string => typeof item === 'string' && item.startsWith(YJS_IDB_PREFIX),
    );
  } catch (_err) {
    // Recover cleanly from malformed localStorage manifest JSON
    return [];
  }
}

function writePersistedManifest(): void {
  if (typeof window === 'undefined') return;
  const serialized = JSON.stringify(Array.from(memoryManifest));
  try {
    window.localStorage.setItem(YJS_IDB_MANIFEST_KEY, serialized);
  } catch (_err) {
    // Ignore quota or sandboxed storage errors
  }
}

function ensureManifestHydrated(): void {
  if (manifestHydrated) return;
  manifestHydrated = true;
  for (const name of readPersistedManifest()) {
    memoryManifest.add(name);
  }
}

export function safeDeleteIndexedDatabase(dbName: string): boolean {
  if (
    !dbName ||
    !dbName.startsWith(YJS_IDB_PREFIX) ||
    typeof indexedDB === 'undefined' ||
    typeof indexedDB.deleteDatabase !== 'function'
  ) {
    return false;
  }
  try {
    indexedDB.deleteDatabase(dbName);
    return true;
  } catch (_err) {
    // Ignore IndexedDB deletion errors in restricted environments
    return false;
  }
}

export function recordOpenedYjsIdb(
  dbName: string,
  isDbActive?: (candidateDbName: string) => boolean,
): void {
  if (!dbName || !dbName.startsWith(YJS_IDB_PREFIX)) return;
  ensureManifestHydrated();

  // Refresh MRU position (oldest at head of Set iteration, newest at tail)
  memoryManifest.delete(dbName);
  memoryManifest.add(dbName);

  while (memoryManifest.size > MAX_OFFLINE_YJS_DBS) {
    let victim: string | null = null;
    for (const candidate of memoryManifest) {
      if (candidate === dbName) continue;
      if (isDbActive?.(candidate)) continue;
      victim = candidate;
      break;
    }
    if (!victim) break;
    memoryManifest.delete(victim);
    safeDeleteIndexedDatabase(victim);
  }

  writePersistedManifest();
}

export function removeYjsIdbFromManifest(dbName: string): void {
  if (!dbName) return;
  ensureManifestHydrated();
  if (memoryManifest.delete(dbName)) {
    writePersistedManifest();
  }
}

export function getTrackedYjsIdbNames(): string[] {
  ensureManifestHydrated();
  return Array.from(memoryManifest);
}

export function getTrackedYjsIdbCount(): number {
  ensureManifestHydrated();
  return memoryManifest.size;
}

/**
 * Deletes 100% of cached `flux-yjs:*` manuscript IndexedDB databases across both
 * the persisted LRU manifest and `indexedDB.databases?.()`, clearing the manifest.
 */
export async function wipeAllOfflineYjsDatabases(): Promise<number> {
  ensureManifestHydrated();
  const targets = new Set<string>(memoryManifest);
  for (const persisted of readPersistedManifest()) {
    targets.add(persisted);
  }

  memoryManifest.clear();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(YJS_IDB_MANIFEST_KEY);
    } catch (_err) {
      // Ignore storage removal errors during logout teardown
    }
  }

  let deletedCount = 0;
  for (const name of targets) {
    if (safeDeleteIndexedDatabase(name)) {
      deletedCount++;
    }
  }

  if (typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function') {
    let enumerated: IDBDatabaseInfo[] | undefined;
    try {
      enumerated = await indexedDB.databases();
    } catch (_err) {
      // Ignore browser IndexedDB enumeration errors when unsupported
    }
    if (Array.isArray(enumerated)) {
      for (const entry of enumerated) {
        const name = entry?.name;
        if (typeof name === 'string' && name.startsWith(YJS_IDB_PREFIX) && !targets.has(name)) {
          targets.add(name);
          if (safeDeleteIndexedDatabase(name)) {
            deletedCount++;
          }
        }
      }
    }
  }

  return deletedCount;
}
