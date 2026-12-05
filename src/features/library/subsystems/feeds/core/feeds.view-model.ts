/**
 * Feeds Subsystem View-Model Facade (Explicit Presentation Surface)
 * Explicitly exposes only the presentation helpers consumed by ui/.
 */
export {
  filterFeedEntriesByReadAndQuery,
  filterFeedEntriesByRetention,
  normalizeFetchedFeedEntries,
  type FeedFetchApiResponse,
  type ParsedFeedEntry,
} from '@/features/library/subsystems/feeds/domain/feed-parser';
