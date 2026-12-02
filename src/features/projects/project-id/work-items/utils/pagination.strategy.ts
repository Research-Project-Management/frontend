/**
 * GoF Strategy Pattern for Work-Item Pagination Merging.
 *
 * Complexity guarantees:
 * - `MapDedupeMergeStrategy.merge`: O(N) time, O(N) auxiliary space, where N is
 *   the total number of items across all fetched pages (O(1) amortized dedup
 *   per item via hash Map, avoiding O(N^2) nested scans).
 * - `hasNextPage`: O(1) time, O(1) space.
 */

export interface PaginationMergeStrategy<T> {
  merge(pages: ReadonlyArray<ReadonlyArray<T>>): T[];
}

export class MapDedupeMergeStrategy<T> implements PaginationMergeStrategy<T> {
  constructor(private readonly getKey: (item: T) => string) {}

  merge(pages: ReadonlyArray<ReadonlyArray<T>>): T[] {
    const seen = new Map<string, T>();
    for (let p = 0; p < pages.length; p++) {
      const page = pages[p];
      for (let i = 0; i < page.length; i++) {
        const item = page[i];
        seen.set(this.getKey(item), item);
      }
    }
    return Array.from(seen.values());
  }
}

export const DEFAULT_WORK_ITEM_PAGE_SIZE = 50;

export function resolveNextPageParam<T>(
  lastPage: ReadonlyArray<T>,
  allPages: ReadonlyArray<ReadonlyArray<T>>,
  pageSize: number = DEFAULT_WORK_ITEM_PAGE_SIZE,
  lastPageParam?: number,
): number | undefined {
  if (!Array.isArray(lastPage) || lastPage.length < pageSize) {
    return undefined;
  }
  return (lastPageParam ?? allPages.length) + 1;
}
