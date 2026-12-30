export type SearchCategory =
  | 'work-items'
  | 'pages'
  | 'library'
  | 'experiments'
  | 'projects';
export type SearchTabId = 'all' | SearchCategory;

export type SearchSpace =
  | { kind: 'project'; spaceId: string; label: string }
  | { kind: 'personal'; spaceId: string; label: string };

export interface SearchResultItem {
  readonly id: string;
  readonly category: SearchCategory;
  readonly title: string;
  readonly subtitle?: string;
  readonly badge?: string;
  readonly href: string;
  readonly score: number;
  readonly spaceSwitch?: {
    readonly spaceId: string;
    readonly name: string;
    readonly avatar?: string | null;
  };
}

export interface SearchQueryContext {
  readonly query: string;
  readonly queryLower: string;
  readonly space: SearchSpace;
  readonly limit: number;
  readonly signal?: AbortSignal;
}

/**
 * GoF Strategy interface for space-scoped search providers.
 * Open-Closed: register new entity providers without modifying the UI or Facade.
 */
export interface SearchProviderStrategy {
  readonly category: SearchCategory;
  readonly label: string;
  supportsSpace(space: SearchSpace): boolean;
  search(ctx: SearchQueryContext): Promise<SearchResultItem[]>;
}

export interface SearchCategoryGroup {
  readonly category: SearchCategory;
  readonly label: string;
  readonly items: readonly SearchResultItem[];
}

export interface SearchTabDefinition {
  readonly id: SearchTabId;
  readonly label: string;
}

/**
 * O(1) relevance scorer for single-pass ranking without heavy NLP overhead.
 */
export function computeMatchScore(
  queryLower: string,
  title: string,
  identifier?: string | null,
): number {
  const idLower = (identifier || '').toLowerCase();
  if (idLower && idLower === queryLower) return 100;
  if (idLower && idLower.startsWith(queryLower)) return 90;

  const titleLower = title.toLowerCase();
  if (titleLower === queryLower) return 85;
  if (titleLower.startsWith(queryLower)) return 75;
  if (titleLower.includes(queryLower)) return 60;
  return 40;
}

/**
 * O(N) single-pass deduplication using Map (O(1) average lookup) + bounded slice.
 */
export function dedupeAndLimitResults(
  items: readonly SearchResultItem[],
  limit: number,
): SearchResultItem[] {
  const seen = new Map<string, SearchResultItem>();
  for (const item of items) {
    const key = `${item.category}:${item.id}`;
    const existing = seen.get(key);
    if (!existing || item.score > existing.score) {
      seen.set(key, item);
    }
  }
  const unique = Array.from(seen.values());
  unique.sort((a, b) => b.score - a.score);
  return unique.slice(0, limit);
}
