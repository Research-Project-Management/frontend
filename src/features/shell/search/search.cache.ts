/**
 * Bounded LRU + TTL Snapshot Cache with Single-Flight Request Coalescing
 * and Per-Provider Deadline Timeout.
 *
 * Modeled after `features/editor` bounded LRU caches to prevent:
 * - Redundant full-list HTTP fetches on every keystroke
 * - Thundering-herd duplicate requests on rapid tab switching (single-flight)
 * - Unbounded memory growth across spaces (O(1) Map LRU eviction)
 * - Slow/hanging endpoints blocking healthy search providers (deadline guard)
 */

interface CacheEntry<T> {
  readonly value: T;
  readonly expiresAt: number;
}

export class BoundedSnapshotCache<T> {
  private readonly store = new Map<string, CacheEntry<T>>();
  private readonly inFlight = new Map<string, Promise<T>>();
  private readonly maxEntries: number;
  private readonly ttlMs: number;

  constructor(options?: { maxEntries?: number; ttlMs?: number }) {
    this.maxEntries = Math.max(1, options?.maxEntries ?? 16);
    this.ttlMs = Math.max(1_000, options?.ttlMs ?? 30_000);
  }

  /**
   * Returns a fresh cached snapshot in O(1), coalesces concurrent fetches
   * via single-flight, or fetches and caches with O(1) LRU eviction.
   */
  async getOrFetch(key: string, fetcher: () => Promise<T>): Promise<T> {
    const now = Date.now();
    const existing = this.store.get(key);
    if (existing && existing.expiresAt > now) {
      // O(1) LRU touch: delete + re-insert moves key to most-recently-used tail
      this.store.delete(key);
      this.store.set(key, existing);
      return existing.value;
    }

    if (existing) {
      this.store.delete(key);
    }

    const pending = this.inFlight.get(key);
    if (pending) {
      return pending;
    }

    const promise = fetcher()
      .then((value) => {
        this.set(key, value);
        return value;
      })
      .finally(() => {
        this.inFlight.delete(key);
      });

    this.inFlight.set(key, promise);
    return promise;
  }

  set(key: string, value: T): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      // O(1) eviction of least-recently-used head entry
      const lruKey = this.store.keys().next().value;
      if (lruKey !== undefined) {
        this.store.delete(lruKey);
      }
    }
    this.store.set(key, {
      value,
      expiresAt: Date.now() + this.ttlMs,
    });
  }

  invalidate(key?: string): void {
    if (key === undefined) {
      this.store.clear();
      return;
    }
    this.store.delete(key);
  }

  get size(): number {
    return this.store.size;
  }
}

/**
 * Wraps a provider search promise with a strict deadline and AbortSignal
 * propagation so one slow/hanging endpoint never stalls healthy providers.
 */
export async function withProviderTimeout<T>(
  task: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  parentSignal?: AbortSignal,
): Promise<T> {
  const controller = new AbortController();

  const onParentAbort = () => controller.abort();
  if (parentSignal) {
    if (parentSignal.aborted) {
      controller.abort();
      throw new Error('Search aborted');
    }
    parentSignal.addEventListener('abort', onParentAbort, { once: true });
  }

  let timerId: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timerId = setTimeout(() => {
      controller.abort();
      reject(new Error(`Search provider timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });

  try {
    return await Promise.race([task(controller.signal), timeoutPromise]);
  } finally {
    if (timerId !== undefined) clearTimeout(timerId);
    if (parentSignal) {
      parentSignal.removeEventListener('abort', onParentAbort);
    }
  }
}

export const spaceSearchKeys = {
  all: ['space-search'] as const,
  space: (spaceKey: string) => ['space-search', spaceKey] as const,
  query: (spaceKey: string, tab: string, query: string) =>
    ['space-search', spaceKey, tab, query] as const,
};

export const SPACE_SEARCH_STALE_TIME = 20_000;
export const SPACE_SEARCH_GC_TIME = 2 * 60_000;
export const SEARCH_PROVIDER_TIMEOUT_MS = 4_000;
