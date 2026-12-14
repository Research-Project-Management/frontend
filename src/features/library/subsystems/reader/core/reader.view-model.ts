/**
 * Reader Subsystem View-Model Facade (Explicit Presentation Surface)
 * Explicitly exposes only the presentation helpers consumed by ui/.
 */
export { safeHttpUrl } from '@/features/library/domain/system-views.policy';
export {
  ANNOTATION_PALETTE_COLORS,
  DEFAULT_ANNOTATION_COLOR,
  PdfAnnotationEngine,
  READER_TOAST_IDS,
  buildReaderPaperUrl,
  calculatePageAspectRatio,
  classifyAttachmentDescriptor,
  computeEffectivePdfPageWidth,
  computeSpreadPairs,
  cropCanvasSelectionToDataUrl,
  cyclePdfSearchMatch,
  formatAnnotationCitation,
  isPageInVirtualWindow,
  resolveEpubOrSnapshot,
  searchPdfPages,
  type PdfTextMatch,
} from '@/features/library/subsystems/reader/domain/reader';
export {
  computeAnnotationRangeIds,
  extractAnnotationFacets,
  filterAndSortAnnotations,
} from '@/features/library/subsystems/reader/domain/annotation-filter';
export {
  buildOutlineSections,
  filterVisibleOutlineSections,
  foldDiacritics,
  resolveActiveOutlineSectionId,
  resolvePdfOutlineFromDoc,
  type FlattenedOutlineSection,
  type PdfOutlineProxyDoc,
} from '@/features/library/subsystems/reader/domain/search-outline';
export {
  type WarmViewerPoolItem,
  warmViewerPool,
} from '@/features/library/subsystems/reader/domain/tab-pool';
export {
  highlightReaderHtml,
  sanitizeReaderHtml,
  type EpubChapter,
  unpackEpubArchiveChapters,
} from '@/features/library/subsystems/reader/domain/epub-html';
export {
  extractPdfPageHoverGeometry,
  normalizePageRotation,
  rotatePointFromCanonical,
  rotateRectFromCanonical,
  rotateRectToCanonical,
  splitVerticalOverlaps,
  type PdfPageHoverGeometry,
  type PdfPageProxyLike,
  type SelectionPageSegment,
} from '@/features/library/subsystems/reader/domain/annotation-geometry';
export {
  AUTHOR_YEAR_CITATION_RE,
  buildSemanticLookupIndex,
  buildSemanticPageOverlays,
  hitTestSemanticOverlays,
  refineSemanticOverlaysWithTextLayer,
  type SemanticOverlayEntry,
  type SemanticPageOverlay,
} from '@/features/library/subsystems/reader/domain/semantic-overlays';
export {
  getFreehandStrokePath,
} from '@/features/library/subsystems/reader/domain/ink-canvas';
export {
  asRecord,
  getNumberField,
  getStringField,
  isRecord,
} from '@/features/library/domain/type-guards';
