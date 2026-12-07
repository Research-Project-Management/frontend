export {
  buildStructuredCreatorsFromAuthors,
  EXTRA_FIELD_FALLBACKS,
  getMergeableFieldsForTypes,
  inspectItemDifferences,
  isFieldEmpty,
  normalizeCompareValue,
  resolveItemFieldValue,
  selectBestMasterItemId,
  selectRecommendedFieldValue,
  type DiffStatus,
  type DuplicateGroupMergeDraft,
  type FieldOptionValue,
  type ItemFieldDiff,
  type MergeFieldDefinition,
  type MergeInspectionResult,
} from './diff-engine';

export {
  aggregateItemAssets,
  computeDuplicateSetKey,
  createInitialDuplicateGroupMergeDraft,
  extractExplicitUserMergeOverrides,
  getDeterministicDuplicateGroupKey,
  mergeItemExtraFields,
  resolveDuplicateMergeFieldOverrides,
  resolveMergeFieldOptionState,
  type AggregatedAssetsSummary,
} from './merge-overrides';
