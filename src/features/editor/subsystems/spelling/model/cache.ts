/**
 * subsystems/spelling/model/cache.ts
 *
 * Pure TypeScript True-LRU spelling result cache, Word-Level Flyweight Verdict Cache,
 * Singleflight deduplicator, and scoped invalidation pub/sub.
 * Zero CodeMirror or React dependencies.
 */

import type { SpellErrorRange } from '../extensions/decorations';

export type CacheInvalidationListener = (removedWord?: string) => void;

export type WordVerdictLookup =
  | { readonly kind: 'valid' }
  | { readonly kind: 'misspelled'; readonly suggestions: string[] }
  | { readonly kind: 'unknown' };

interface WordFlyweightPartition {
  readonly validWords: Set<string>;
  readonly misspelledMap: Map<string, string[]>;
}

const DEFAULT_MAX_ENTRIES = 32;
const DEFAULT_MAX_VALID_WORDS = 30_000;
const DEFAULT_MAX_MISSPELLED_WORDS = 4_096;
const VALID_HIT: WordVerdictLookup = { kind: 'valid' };
const UNKNOWN_HIT: WordVerdictLookup = { kind: 'unknown' };

export function hashSpellingInput(projectId: string, language: string, text: string): string {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `${projectId}|${language}|${text.length}:${hash >>> 0}`;
}

export class SpellingCache {
  private readonly results = new Map<string, SpellErrorRange[]>();
  private readonly inFlight = new Map<string, Promise<SpellErrorRange[] | null>>();
  private readonly wordPartitions = new Map<string, WordFlyweightPartition>();
  private readonly wordInFlight = new Map<string, Promise<Map<string, string[]> | null>>();
  private readonly listeners = new Set<CacheInvalidationListener>();
  private epoch = 0;

  constructor(
    private readonly maxEntries = DEFAULT_MAX_ENTRIES,
    private readonly maxValidWords = DEFAULT_MAX_VALID_WORDS,
    private readonly maxMisspelledWords = DEFAULT_MAX_MISSPELLED_WORDS,
  ) {}

  public getEpoch(): number {
    return this.epoch;
  }

  private getOrCreateWordPartition(projectId: string, language: string): WordFlyweightPartition {
    const scopeKey = `${projectId}|${language}`;
    let partition = this.wordPartitions.get(scopeKey);
    if (!partition) {
      partition = {
        validWords: new Set<string>(),
        misspelledMap: new Map<string, string[]>(),
      };
      this.wordPartitions.set(scopeKey, partition);
    }
    return partition;
  }

  /**
   * O(1) Flyweight verdict lookup for an individual word in `(projectId, language)`.
   */
  public lookupWordVerdict(
    projectId: string,
    language: string,
    word: string,
  ): WordVerdictLookup {
    const partition = this.wordPartitions.get(`${projectId}|${language}`);
    if (!partition) return UNKNOWN_HIT;
    if (partition.validWords.has(word)) return VALID_HIT;
    const suggestions = partition.misspelledMap.get(word);
    if (suggestions !== undefined) {
      // Refresh True-LRU recency in O(1)
      partition.misspelledMap.delete(word);
      partition.misspelledMap.set(word, suggestions);
      return { kind: 'misspelled', suggestions };
    }
    return UNKNOWN_HIT;
  }

  /**
   * Commits backend verdicts for `checkedWords` into the Word-Level Flyweight Cache
   * iff `requestEpoch === this.epoch`.
   */
  public recordWordVerdicts(
    projectId: string,
    language: string,
    requestEpoch: number,
    checkedWords: readonly string[],
    errors: ReadonlyArray<{ word: string; suggestions?: string[] }>,
  ): Map<string, string[]> {
    const errorMap = new Map<string, string[]>();
    for (const err of errors) {
      if (err.word) {
        errorMap.set(err.word, err.suggestions ?? []);
      }
    }

    if (this.epoch !== requestEpoch) {
      return errorMap;
    }

    const partition = this.getOrCreateWordPartition(projectId, language);
    for (const word of checkedWords) {
      const suggestions = errorMap.get(word);
      if (suggestions !== undefined) {
        partition.validWords.delete(word);
        if (partition.misspelledMap.has(word)) {
          partition.misspelledMap.delete(word);
        } else if (partition.misspelledMap.size >= this.maxMisspelledWords) {
          const oldest = partition.misspelledMap.keys().next().value;
          if (oldest !== undefined) partition.misspelledMap.delete(oldest);
        }
        partition.misspelledMap.set(word, suggestions);
      } else {
        partition.misspelledMap.delete(word);
        if (!partition.validWords.has(word)) {
          if (partition.validWords.size >= this.maxValidWords) {
            const oldestValid = partition.validWords.values().next().value;
            if (oldestValid !== undefined) partition.validWords.delete(oldestValid);
          }
          partition.validWords.add(word);
        }
      }
    }

    return errorMap;
  }

  /**
   * Singleflight deduplication for incremental unknown-word batches.
   */
  public checkUnknownBatchSingleflight(
    batchKey: string,
    compute: () => Promise<Map<string, string[]> | null>,
  ): Promise<Map<string, string[]> | null> {
    let pending = this.wordInFlight.get(batchKey);
    if (!pending) {
      pending = compute().finally(() => {
        if (this.wordInFlight.get(batchKey) === pending) {
          this.wordInFlight.delete(batchKey);
        }
      });
      this.wordInFlight.set(batchKey, pending);
    }
    return pending;
  }

  public get(key: string): SpellErrorRange[] | undefined {
    const hit = this.results.get(key);
    if (!hit) return undefined;
    this.results.delete(key);
    this.results.set(key, hit);
    return hit;
  }

  public getOrCompute(
    key: string,
    requestEpoch: number,
    compute: () => Promise<SpellErrorRange[] | null>,
  ): Promise<SpellErrorRange[] | null> {
    let pending = this.inFlight.get(key);
    if (!pending) {
      pending = compute()
        .then((ranges) => {
          if (ranges !== null && this.epoch === requestEpoch) {
            if (this.results.size >= this.maxEntries) {
              const oldestKey = this.results.keys().next().value;
              if (oldestKey !== undefined) this.results.delete(oldestKey);
            }
            this.results.set(key, ranges);
          }
          return ranges;
        })
        .finally(() => {
          if (this.inFlight.get(key) === pending) {
            this.inFlight.delete(key);
          }
        });
      this.inFlight.set(key, pending);
    }
    return pending;
  }

  public invalidate(removedWord?: string, projectId?: string): void {
    this.epoch++;
    if (projectId) {
      const prefix = `${projectId}|`;
      for (const key of this.results.keys()) {
        if (key.startsWith(prefix)) this.results.delete(key);
      }
      for (const key of this.inFlight.keys()) {
        if (key.startsWith(prefix)) this.inFlight.delete(key);
      }
      for (const key of this.wordPartitions.keys()) {
        if (key.startsWith(prefix)) this.wordPartitions.delete(key);
      }
      for (const key of this.wordInFlight.keys()) {
        if (key.startsWith(prefix)) this.wordInFlight.delete(key);
      }
    } else {
      this.results.clear();
      this.inFlight.clear();
      this.wordPartitions.clear();
      this.wordInFlight.clear();
    }
    for (const listener of this.listeners) {
      listener(removedWord);
    }
  }

  public subscribe(listener: CacheInvalidationListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const spellingCache = new SpellingCache();
