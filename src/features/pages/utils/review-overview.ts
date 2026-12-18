export interface ReviewOverviewRow {
  id?: string;
  pageId?: string;
  unresolvedComments?: number;
  unresolvedCount?: number;
  openSuggestions?: number;
  reviewStatus?: string;
  status?: string;
  counts?: {
    openCommentsCount?: number;
    pendingSuggestionsCount?: number;
  };
}

const ACTIVE_REVIEW_STATUSES = new Set(['in_review', 'changes_requested']);

export function getNeedsReviewPageIds(rows: readonly ReviewOverviewRow[]): string[] {
  return rows
    .filter((row) => {
      const openComments =
        row.counts?.openCommentsCount ?? row.unresolvedComments ?? row.unresolvedCount ?? 0;
      const pendingSuggestions = row.counts?.pendingSuggestionsCount ?? row.openSuggestions ?? 0;
      const reviewStatus = row.reviewStatus ?? row.status;
      return (
        openComments > 0 ||
        pendingSuggestions > 0 ||
        (reviewStatus ? ACTIVE_REVIEW_STATUSES.has(reviewStatus) : false)
      );
    })
    .map((row) => row.pageId || row.id)
    .filter((id): id is string => Boolean(id));
}
