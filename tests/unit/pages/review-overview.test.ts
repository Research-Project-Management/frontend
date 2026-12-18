import { describe, expect, it } from 'vitest';
import { getNeedsReviewPageIds } from '@/features/pages/utils/review-overview';

describe('getNeedsReviewPageIds', () => {
  it('reads the canonical nested review counts returned by the backend', () => {
    expect(
      getNeedsReviewPageIds([
        { id: 'page-open-comment', counts: { openCommentsCount: 1 } },
        { id: 'page-pending-change', counts: { pendingSuggestionsCount: 2 } },
        { id: 'page-clean', counts: { openCommentsCount: 0, pendingSuggestionsCount: 0 } },
      ]),
    ).toEqual(['page-open-comment', 'page-pending-change']);
  });

  it('includes pages whose review status requires attention', () => {
    expect(
      getNeedsReviewPageIds([
        { pageId: 'page-in-review', reviewStatus: 'in_review' },
        { pageId: 'page-changes-requested', reviewStatus: 'changes_requested' },
        { pageId: 'page-approved', reviewStatus: 'approved' },
      ]),
    ).toEqual(['page-in-review', 'page-changes-requested']);
  });
});
