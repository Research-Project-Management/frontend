/**
 * prefix-trie.ts
 *
 * High-Performance Compact Prefix Trie & Partitioned Flyweight Symbol Catalog (Domain Layer).
 * Location: `features/editor/domain/latex/prefix-trie.ts`
 *
 * Complexity & GoF Architecture:
 * - Zero-allocation `collectSubtree` iterator stack (`node.children.values()`, stops at `limit`).
 * - Two independent Flyweight partitions (`BibCitationPartition` & `TexSymbolPartition`) so
 *   typing in `.tex` files reuses the BibTeX citation index in O(1) without rebuilding.
 * - Token-posting citation index (minimum length 2 + citekey/year) with O(K) multi-word
 *   token intersection — zero quadratic suffix strings and zero linear NFD fallback scans.
 */

class TrieNode<T> {
  public children = new Map<string, TrieNode<T>>();
  public values: T[] = [];
  public isTerminal = false;
}

export interface TrieSearchOptions {
  limit?: number;
  caseSensitive?: boolean;
}

const WORD_SPLIT_RE = /[^\p{L}\p{N}]+/u;
const DIACRITIC_MARKS_RE = /[\u0300-\u036f]/g;

export class PrefixTrie<T> {
  private root = new TrieNode<T>();
  private sizeCount = 0;

  /**
   * Fast Vietnamese & Latin diacritic stripper for normalized token search.
   */
  public static normalize(text: string): string {
    return text
      .normalize('NFD')
      .replace(DIACRITIC_MARKS_RE, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'd')
      .toLowerCase()
      .trim();
  }

  public clear(): void {
    this.root = new TrieNode<T>();
    this.sizeCount = 0;
  }

  public get size(): number {
    return this.sizeCount;
  }

  public insert(key: string, value: T): void {
    if (!key) return;
    const cleanKey = key.trim().toLowerCase();
    if (!cleanKey) return;

    let current = this.root;
    for (let i = 0; i < cleanKey.length; i++) {
      const char = cleanKey[i]!;
      let next = current.children.get(char);
      if (!next) {
        next = new TrieNode<T>();
        current.children.set(char, next);
      }
      current = next;
    }

    current.isTerminal = true;
    current.values.push(value);
    this.sizeCount++;
  }

  public insertNormalized(key: string, value: T): void {
    this.insert(key, value);
    const norm = PrefixTrie.normalize(key);
    if (norm !== key.trim().toLowerCase()) {
      this.insert(norm, value);
    }
  }

  public findExact(key: string): T | undefined {
    if (!key) return undefined;
    const cleanKey = key.trim().toLowerCase();
    let current = this.root;
    for (let i = 0; i < cleanKey.length; i++) {
      const next = current.children.get(cleanKey[i]!);
      if (!next) return undefined;
      current = next;
    }
    return current.isTerminal && current.values.length > 0 ? current.values[0] : undefined;
  }

  public findPrefix(prefix: string, options?: TrieSearchOptions): T[] {
    const limit = options?.limit ?? 50;
    if (limit <= 0) return [];
    const cleanPrefix = prefix.trim().toLowerCase();
    if (!cleanPrefix) {
      return this.collectSubtree(this.root, limit);
    }

    let current = this.root;
    for (let i = 0; i < cleanPrefix.length; i++) {
      const next = current.children.get(cleanPrefix[i]!);
      if (!next) return [];
      current = next;
    }

    return this.collectSubtree(current, limit);
  }

  /**
   * Traverses subtree via direct Map iterator stack (`node.children.values()`) without
   * allocating `Array.from(...)` per node, terminating immediately once `results.length >= limit`.
   */
  private collectSubtree(startNode: TrieNode<T>, limit: number): T[] {
    const results: T[] = [];
    const seen = new Set<T>();

    const collectNodeValues = (node: TrieNode<T>): boolean => {
      if (node.isTerminal && node.values.length > 0) {
        for (const val of node.values) {
          if (!seen.has(val)) {
            seen.add(val);
            results.push(val);
            if (results.length >= limit) return true;
          }
        }
      }
      return false;
    };

    if (collectNodeValues(startNode) || startNode.children.size === 0) {
      return results;
    }

    const iterStack: Array<IterableIterator<TrieNode<T>>> = [startNode.children.values()];
    while (iterStack.length > 0) {
      const top = iterStack[iterStack.length - 1]!;
      const step = top.next();
      if (step.done) {
        iterStack.pop();
        continue;
      }
      const child = step.value;
      if (collectNodeValues(child)) return results;
      if (child.children.size > 0) {
        iterStack.push(child.children.values());
      }
    }

    return results;
  }
}

export interface IndexableCitation {
  key: string;
  author?: string;
  title?: string;
  journal?: string;
  year?: string;
}

/**
 * Flyweight Partition 1: BibTeX & Workspace Library Citations.
 * Rebuilt ONLY when `.bib`, `\bibitem`, or workspace library citations mutate.
 */
export class BibCitationPartition<CitationType extends IndexableCitation> {
  public readonly citationKeyTrie = new PrefixTrie<CitationType>();
  public readonly citationTokenTrie = new PrefixTrie<CitationType>();
  public readonly byLowerKey = new Map<string, CitationType>();
  private knownLowerKeysSet = new Set<string>();

  public clear(): void {
    this.citationKeyTrie.clear();
    this.citationTokenTrie.clear();
    this.byLowerKey.clear();
    this.knownLowerKeysSet = new Set<string>();
  }

  public get knownBibKeysLower(): ReadonlySet<string> {
    return this.knownLowerKeysSet;
  }

  public rebuild(citations: readonly CitationType[]): void {
    this.clear();
    const nextLowerKeys = new Set<string>();

    for (const entry of citations) {
      if (!entry.key) continue;
      const lowerKey = entry.key.toLowerCase();
      this.byLowerKey.set(lowerKey, entry);
      nextLowerKeys.add(lowerKey);
      this.citationKeyTrie.insertNormalized(entry.key, entry);

      const entryTokens = new Set<string>();
      const collectWords = (raw?: string) => {
        if (!raw) return;
        for (const token of raw.split(WORD_SPLIT_RE)) {
          if (token.length >= 2) {
            entryTokens.add(token.toLowerCase());
          }
        }
      };

      collectWords(entry.key);
      if (entry.year && entry.year.trim().length >= 2) {
        entryTokens.add(entry.year.trim().toLowerCase());
      }
      collectWords(entry.author);
      collectWords(entry.title);
      collectWords(entry.journal);

      for (const tok of entryTokens) {
        this.citationTokenTrie.insertNormalized(tok, entry);
      }
    }

    this.knownLowerKeysSet = nextLowerKeys;
  }

  public search(query: string, limit: number): CitationType[] {
    const normQ = PrefixTrie.normalize(query);
    if (!normQ) return [];

    const rawParts = normQ.split(WORD_SPLIT_RE).filter(Boolean);
    if (rawParts.length <= 1) {
      const token = rawParts[0] ?? normQ;
      const keyHits = this.citationKeyTrie.findPrefix(token, { limit });
      const tokenHits = this.citationTokenTrie.findPrefix(token, { limit });
      const seen = new Set<string>();
      const results: CitationType[] = [];

      for (const item of keyHits) {
        const k = item.key.toLowerCase();
        if (!seen.has(k)) {
          seen.add(k);
          results.push(item);
          if (results.length >= limit) return results;
        }
      }
      for (const item of tokenHits) {
        const k = item.key.toLowerCase();
        if (!seen.has(k)) {
          seen.add(k);
          results.push(item);
          if (results.length >= limit) return results;
        }
      }
      return results;
    }

    // Multi-word token intersection in O(K): keep tokens >= 2 chars plus trailing prefix token
    const activeTokens = rawParts.filter(
      (tok, idx) => tok.length >= 2 || idx === rawParts.length - 1,
    );
    if (activeTokens.length === 0) return [];

    const postingLimit = Math.max(limit * 8, 400);
    const tokenBuckets: Array<Map<string, CitationType>> = [];

    for (const tok of activeTokens) {
      const bucket = new Map<string, CitationType>();
      for (const item of this.citationKeyTrie.findPrefix(tok, { limit: postingLimit })) {
        bucket.set(item.key.toLowerCase(), item);
      }
      for (const item of this.citationTokenTrie.findPrefix(tok, { limit: postingLimit })) {
        const k = item.key.toLowerCase();
        if (!bucket.has(k)) bucket.set(k, item);
      }
      if (bucket.size === 0) return [];
      tokenBuckets.push(bucket);
    }

    tokenBuckets.sort((a, b) => a.size - b.size);
    const smallest = tokenBuckets[0]!;
    const results: CitationType[] = [];

    for (const [k, candidate] of smallest) {
      let inAll = true;
      for (let i = 1; i < tokenBuckets.length; i++) {
        if (!tokenBuckets[i]!.has(k)) {
          inAll = false;
          break;
        }
      }
      if (inAll) {
        results.push(candidate);
        if (results.length >= limit) break;
      }
    }
    return results;
  }
}

/**
 * Flyweight Partition 2: TeX Document Symbols (`\label`, `\newcommand`, `\newenvironment`).
 */
export class TexSymbolPartition<
  LabelType extends { name: string },
  CommandType extends { name: string },
  EnvType extends { name: string },
> {
  public readonly labelTrie = new PrefixTrie<LabelType>();
  public readonly commandTrie = new PrefixTrie<CommandType>();
  public readonly environmentTrie = new PrefixTrie<EnvType>();
  private knownLabelsSet = new Set<string>();

  public clear(): void {
    this.labelTrie.clear();
    this.commandTrie.clear();
    this.environmentTrie.clear();
    this.knownLabelsSet = new Set<string>();
  }

  public get knownLabels(): ReadonlySet<string> {
    return this.knownLabelsSet;
  }

  public rebuild(
    labels: readonly LabelType[],
    commands: readonly CommandType[],
    environments: readonly EnvType[],
  ): void {
    this.clear();
    const nextLabels = new Set<string>();

    for (const label of labels) {
      if (!label.name) continue;
      nextLabels.add(label.name);
      this.labelTrie.insert(label.name, label);
      const colonIdx = label.name.indexOf(':');
      if (colonIdx > 0 && colonIdx < label.name.length - 1) {
        this.labelTrie.insert(label.name.substring(colonIdx + 1), label);
      }
    }
    this.knownLabelsSet = nextLabels;

    for (const cmd of commands) {
      if (!cmd.name) continue;
      this.commandTrie.insert(cmd.name, cmd);
      if (cmd.name.startsWith('\\')) {
        this.commandTrie.insert(cmd.name.substring(1), cmd);
      }
    }

    for (const env of environments) {
      if (!env.name) continue;
      this.environmentTrie.insert(env.name, env);
    }
  }
}

/**
 * Composite Partitioned Flyweight Symbol Catalog.
 */
export class LatexSymbolCatalog<
  CitationType extends IndexableCitation,
  LabelType extends { name: string },
  CommandType extends { name: string },
  EnvType extends { name: string },
> {
  public readonly bibPartition = new BibCitationPartition<CitationType>();
  public readonly texPartition = new TexSymbolPartition<LabelType, CommandType, EnvType>();

  public get citationKeyTrie(): PrefixTrie<CitationType> {
    return this.bibPartition.citationKeyTrie;
  }
  public get citationTokenTrie(): PrefixTrie<CitationType> {
    return this.bibPartition.citationTokenTrie;
  }
  public get labelTrie(): PrefixTrie<LabelType> {
    return this.texPartition.labelTrie;
  }
  public get commandTrie(): PrefixTrie<CommandType> {
    return this.texPartition.commandTrie;
  }
  public get environmentTrie(): PrefixTrie<EnvType> {
    return this.texPartition.environmentTrie;
  }

  public clear(): void {
    this.bibPartition.clear();
    this.texPartition.clear();
  }
}
