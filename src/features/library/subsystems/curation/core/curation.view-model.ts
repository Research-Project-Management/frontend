/**
 * Curation Subsystem View-Model Facade (Explicit Presentation Surface)
 * Explicitly exposes only the presentation helpers consumed by ui/.
 */
export {
  extractExplicitUserMergeOverrides,
  inspectItemDifferences,
  resolveMergeFieldOptionState,
  selectBestMasterItemId,
  type ItemFieldDiff,
} from '@/features/library/subsystems/curation/domain/diff';
