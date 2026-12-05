import { z } from 'zod';
import { primaryFileSchema, createNoteSchema, updateNoteSchema } from '@/features/library/types/items.types';

export { primaryFileSchema, createNoteSchema, updateNoteSchema };

export type {
  ItemFieldDefinition,
  SchemaFieldDefinition,
  SchemaItemTypeDefinition,
} from '@/features/library/types/item-types.types';

export const annotationRectSchema = z.object({
  x1: z.number(),
  y1: z.number(),
  x2: z.number(),
  y2: z.number(),
  width: z.number().optional(),
  height: z.number().optional(),
  paths: z.array(z.string()).optional(),
  imageDataUrl: z.string().optional(),
});

export const annotationTypeSchema = z.enum([
  'highlight',
  'underline',
  'strike',
  'strikethrough',
  'note',
  'rect',
  'box',
  'area',
  'image',
  'text',
  'ink',
]);

const baseAnnotationFields = {
  color: z.string().default('#ffd400'),
  type: annotationTypeSchema.default('highlight'),
  text: z.string().optional(),
  quoteText: z.string().optional(),
  selectedText: z.string().optional(),
  comment: z.string().optional(),
  pageLabel: z.string().nullable().optional(),
  x: z.number().min(0).max(1).optional(),
  y: z.number().min(0).max(1).optional(),
  rects: z.array(annotationRectSchema).optional(),
  boundingRect: annotationRectSchema.optional(),
  rectCoords: z.unknown().optional(),
  tags: z.array(z.string()).default([]).optional(),
};

export const readerAnnotationSchema = z.object({
  id: z.string(),
  documentId: z.string().optional(),
  itemId: z.string().optional(),
  paperId: z.string().optional(),
  attachmentId: z.string().optional(),
  pageNumber: z.number().int().positive().optional(),
  pageIndex: z.number().int().nonnegative().optional(),
  annotationSortIndex: z.string().nullable().optional(),
  ...baseAnnotationFields,
  version: z.number().optional(),
  authorId: z.string().optional(),
  authorName: z.string().optional(),
  createdAt: z.string().default('').optional(),
  updatedAt: z.string().optional(),
});

export const createAnnotationSchema = z.object({
  id: z.string().uuid().optional(),
  itemId: z.string().optional(),
  paperId: z.string().optional(),
  attachmentId: z.string().optional(),
  pageNumber: z.number().int().positive().optional(),
  pageIndex: z.number().int().nonnegative().optional(),
  annotationSortIndex: z.string().optional(),
  ...baseAnnotationFields,
});

export const updateAnnotationSchema = z.object({
  type: annotationTypeSchema.optional(),
  color: z.string().optional(),
  comment: z.string().optional(),
  text: z.string().optional(),
  quoteText: z.string().optional(),
  pageLabel: z.string().nullable().optional(),
  tags: z.array(z.string()).optional(),
  rects: z.array(annotationRectSchema).optional(),
  boundingRect: annotationRectSchema.optional(),
  rectCoords: z.unknown().optional(),
  expectedVersion: z.number().int().positive().optional(),
});

export const readerFitModeSchema = z.enum(['fit-width', 'fit-page', 'auto', 'custom']);
export const readerThemeSchema = z.enum(['normal', 'sepia', 'dark', 'invert']);

export const creatorTypeSchema = z
  .enum([
    'author',
    'editor',
    'translator',
    'contributor',
    'advisor',
    'reviewer',
    'seriesEditor',
    'bookAuthor',
  ])
  .or(z.string());

export const documentCreatorSchema = z.object({
  id: z.string().optional(),
  orderIndex: z.number().optional(),
  creatorType: creatorTypeSchema.optional(),
  name: z.string().optional(),
  fullName: z.string().optional(),
  firstName: z.string().optional(),
  lastName: z.string().optional(),
  given: z.string().optional(),
  family: z.string().optional(),
  fieldMode: z.number().optional(),
  shortName: z.string().optional(),
  role: z.string().optional(),
});

export const documentAttachmentSchema = z
  .object({
    id: z.string(),
    itemId: z.string().optional(),
    attachmentType: z.string().optional(),
    viewerFormat: z.enum(['pdf', 'epub', 'snapshot']).or(z.string()).optional(),
    isPrimary: z.boolean().optional(),
    mimeType: z.string().optional(),
    contentType: z.string().optional(),
    filename: z.string().optional(),
    fileId: z.string().optional(),
    url: z.string().optional(),
    size: z.number().optional(),
    linkMode: z.string().optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
  })
  .passthrough();

export const readerNoteSchema = z.object({
  id: z.string(),
  projectId: z.string().optional(),
  itemId: z.string().nullable().optional(),
  title: z.string().optional(),
  contentJson: z.unknown().optional(),
  contentMd: z.string().optional(),
  tags: z.array(z.string()).optional(),
  version: z.number().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

export const readerCollectionSchema = z.object({
  id: z.string(),
  projectId: z.string().optional(),
  name: z.string(),
  description: z.string().optional(),
  color: z.string().optional(),
  icon: z.string().optional(),
  parentId: z.string().nullable().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

export const documentReadingStateSchema = z.object({
  readStatus: z.enum(['unread', 'reading', 'completed']).default('unread'),
  rating: z.number().int().min(0).max(5).default(0),
  currentPage: z.number().int().positive().default(1).optional(),
  scrollPosition: z.unknown().nullable().optional(),
  lastOpenedAt: z.string().nullable().optional(),
  lastReadAt: z.string().nullable().optional(),
});

export const documentTagSchema = z.union([
  z.object({ id: z.string(), name: z.string(), color: z.string().optional() }),
  z.string(),
]);

const documentPublicationFields = {
  abstractNote: z.string().nullable().optional(),
  year: z.number().nullable().optional(),
  doi: z.string().nullable().optional(),
  publicationTitle: z.string().nullable().optional(),
  journalAbbreviation: z.string().nullable().optional(),
  publisher: z.string().nullable().optional(),
  place: z.string().nullable().optional(),
  volume: z.string().nullable().optional(),
  issue: z.string().nullable().optional(),
  pages: z.string().nullable().optional(),
  numberOfPages: z.string().nullable().optional(),
  edition: z.string().nullable().optional(),
  date: z.string().nullable().optional(),
  number: z.string().nullable().optional(),
  reportNumber: z.string().nullable().optional(),
  patentNumber: z.string().nullable().optional(),
  issueDate: z.string().nullable().optional(),
  priorityDate: z.string().nullable().optional(),
  issuingAuthority: z.string().nullable().optional(),
  authority: z.string().nullable().optional(),
  assignee: z.string().nullable().optional(),
  country: z.string().nullable().optional(),
  accessDate: z.string().nullable().optional(),
  pmid: z.string().nullable().optional(),
  pmcid: z.string().nullable().optional(),
  issn: z.string().nullable().optional(),
  isbn: z.string().nullable().optional(),
  arxivId: z.string().nullable().optional(),
  callNumber: z.string().nullable().optional(),
  genre: z.string().nullable().optional(),
};

export const readerDocumentSchema = z
  .object({
    id: z.string(),
    projectId: z.string().optional(),
    collectionIds: z.array(z.string()).optional(),
    collections: z.array(readerCollectionSchema).optional(),
    title: z.string(),
    itemType: z.string().optional(),
    ...documentPublicationFields,
    authors: z.array(z.string()).optional(),
    creators: z.array(documentCreatorSchema).optional(),
    publicationDate: z.string().nullable().optional(),
    citationCount: z.number().optional(),
    referenceCount: z.number().nullable().optional(),
    citationKey: z.string().nullable().optional(),
    bibtex: z.string().nullable().optional(),
    url: z.string().nullable().optional(),
    filename: z.string().nullable().optional(),
    readingState: documentReadingStateSchema.optional(),
    attachments: z.array(documentAttachmentSchema).optional(),
    primaryFile: primaryFileSchema.nullable().optional(),
    notes: z.array(readerNoteSchema).optional(),
    tags: z.array(documentTagSchema).optional(),
    labels: z.array(z.string()).optional(),
    contributors: z.array(z.unknown()).optional(),
    extra: z.string().nullable().optional(),
    extraFields: z.record(z.string(), z.unknown()).nullable().optional(),
    isRetracted: z.boolean().optional(),
    retractionDetails: z.unknown().optional(),
    retractionNature: z.string().optional(),
    openAccessPdfUrl: z.string().nullable().optional(),
    version: z.number().optional(),
    expectedVersion: z.number().optional(),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
  })
  .passthrough();

// ── Form Schemas for React Hook Form ──────────────────────────────────────────

export const annotationFormSchema = z.object({
  quoteText: z.string().trim().optional(),
  comment: z.string().trim().optional(),
  color: z.string().optional(),
  pageLabel: z.string().trim().optional(),
  tags: z.array(z.string()).optional(),
});

// ── Document Fulltext Structured Schemas ─────────────────────────────────────

export const documentBoundingBoxSchema = z.object({
  page: z.number(),
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
});

export const documentSectionSchema = z.object({
  id: z.string(),
  num: z.string(),
  title: z.string(),
  paragraphs: z.array(z.string()),
  page: z.number(),
  coords: documentBoundingBoxSchema.optional(),
  imradCategory: z
    .enum(['introduction', 'methods', 'results', 'discussion', 'conclusion', 'other'])
    .default('other'),
});

export const documentFigureSchema = z.object({
  id: z.string(),
  label: z.string(),
  caption: z.string(),
  page: z.number(),
  coords: documentBoundingBoxSchema.optional(),
});

export const documentTableSchema = z.object({
  id: z.string(),
  label: z.string(),
  caption: z.string(),
  page: z.number(),
  coords: documentBoundingBoxSchema.optional(),
  headers: z.array(z.string()).optional(),
  rows: z.array(z.array(z.string())).optional(),
  markdown: z.string().optional(),
});

export const documentFormulaSchema = z.object({
  id: z.string(),
  label: z.string().optional(),
  text: z.string(),
  page: z.number(),
  coords: documentBoundingBoxSchema.optional(),
});

export const documentReferenceSchema = z.object({
  id: z.string().optional(),
  title: z.string().optional(),
  authors: z.array(z.string()).default([]),
  year: z.number().optional(),
  journal: z.string().optional(),
  volume: z.string().optional(),
  issue: z.string().optional(),
  pages: z.string().optional(),
  doi: z.string().optional(),
  arxivId: z.string().optional(),
  rawCitation: z.string().optional(),
});

export const documentFulltextPageSchema = z.object({
  pageNumber: z.number(),
  text: z.string(),
});

export const documentFulltextSchema = z
  .object({
    title: z.string().optional(),
    abstract: z.string().optional(),
    markdown: z.string().optional(),
    plainText: z.string().optional(),
    pageCount: z.number().optional(),
    pages: z.array(documentFulltextPageSchema).optional(),
    sections: z.array(documentSectionSchema).default([]),
    figures: z.array(documentFigureSchema).default([]),
    tables: z.array(documentTableSchema).default([]),
    formulas: z.array(documentFormulaSchema).default([]),
    references: z.array(documentReferenceSchema).default([]),
    sectionCount: z.number().optional(),
    figureCount: z.number().optional(),
    tableCount: z.number().optional(),
    formulaCount: z.number().optional(),
    referenceCount: z.number().optional(),
  })
  .passthrough();

// ── Inferred Types & Interfaces ──────────────────────────────────────────────

export type AnnotationRect = z.infer<typeof annotationRectSchema>;
export type AnnotationType = z.infer<typeof annotationTypeSchema>;
export type ReaderAnnotation = z.infer<typeof readerAnnotationSchema>;
export type CreateAnnotationDto = z.infer<typeof createAnnotationSchema>;
export type UpdateAnnotationDto = z.infer<typeof updateAnnotationSchema>;
export type ReaderFitMode = z.infer<typeof readerFitModeSchema>;
export type ReaderTheme = z.infer<typeof readerThemeSchema>;

export type DocumentCreator = z.infer<typeof documentCreatorSchema>;

export type ReaderDocument = z.infer<typeof readerDocumentSchema>;

export type AnnotationFormData = z.infer<typeof annotationFormSchema>;
export type DocumentFulltext = z.infer<typeof documentFulltextSchema>;

export interface PdfOutlineItem {
  title: string;
  pageNumber: number;
  yRatio?: number;
  dest?: unknown;
  items?: PdfOutlineItem[];
}

export interface ReaderNavigationTarget {
  pageNumber: number;
  annotationId?: string;
  yRatio?: number;
  coords?: AnnotationRect;
  timestamp: number;
}

export interface DroppedField {
  field: string;
  label: string;
  value: unknown;
}

export interface FieldMappingChange {
  fromField: string;
  toField: string;
  value: unknown;
  rule: 'direct' | 'base-semantic' | 'special-rule';
}

export interface CreatorRoleChange {
  creator: Record<string, unknown>;
  fromRole: string;
  toRole: string;
  reason: 'preserved' | 'primary-fallback' | 'secondary-fallback';
}

export interface TypeConversionPreview {
  sourceType: string;
  targetType: string;
  preservedFields: string[];
  mappedFields?: FieldMappingChange[];
  remappedFields?: unknown[];
  droppedFields: DroppedField[];
  creatorChanges?: CreatorRoleChange[];
  preservedCreators?: unknown[];
  remappedCreators?: unknown[];
  newAvailableFields?: Array<
    | string
    | {
        field: string;
        label: string;
        category?: string;
        type?: string;
      }
  >;
  schemaUnsupportedFields?: string[];
  schemaUnsupportedFieldLabels?: string[];
  projectedItem?: Record<string, unknown>;
  unmappedRetained?: Record<string, unknown>;
  hasLoss?: boolean;
}

export interface ReaderTab {
  id: string;
  title: string;
  type: 'library' | 'paper';
  currentPage?: number;
  scrollTop?: number;
  zoom?: number;
  fitMode?: ReaderFitMode;
  rotation?: number;
  theme?: ReaderTheme;
  viewMode?: 'single' | 'continuous' | 'spread';
  splitMode?: 'none' | 'horizontal' | 'vertical';
  secondaryPage?: number;
  interactionMode?: 'select' | 'hand';
  attachmentId?: string | null;
  fileUrl?: string;
  projectId?: string | null;
}

export interface ActiveHighlightTooltipState {
  id: string;
  quote?: string;
  comment?: string;
  color?: string;
  top: number;
  left: number;
  ann: ReaderAnnotation;
}

export interface InlineTextInputState {
  pageNum: number;
  normX: number;
  normY: number;
  text: string;
}

export interface AreaSelectionState {
  pageNum: number;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  active: boolean;
}

export interface InkDrawingState {
  pageNum: number;
  paths: string[];
  currentPoints: Array<{ x: number; y: number }>;
  active: boolean;
}

// ── Reader Search, Viewport & Outline Domain Types ───────────────────────────

export interface ViewportParams {
  containerWidth: number;
  containerHeight: number;
  zoom: number;
  fitMode?: 'fit-width' | 'fit-page' | 'page-width' | 'page-fit' | 'auto' | 'custom';
  viewMode?: 'continuous' | 'single' | 'spread';
}

export interface PdfTextMatch {
  matchIndex: number;
  pageNumber: number;
  matchedText: string;
  snippet: string;
  charOffset: number;
}

export interface PdfSearchCycleResult {
  activeMatchIndex: number;
  displayPosition: string;
  targetPageNumber: number | null;
  activeMatch: PdfTextMatch | null;
}

export interface PdfOutlineNode {
  title: string;
  pageNumber: number;
  yRatio?: number;
  items?: PdfOutlineNode[];
  children?: PdfOutlineNode[];
}

export interface FlattenedOutlineSection {
  id: string;
  num: string;
  title: string;
  page?: number;
  yRatio?: number;
  level: number;
  hasChildren: boolean;
  parentId: string | null;
}

export interface PdfOutlineProxyDoc {
  getOutline?: () => Promise<
    Array<{
      title?: string;
      dest?: string | Array<unknown> | null;
      items?: Array<unknown>;
    }> | null
  >;
  getDestination?: (dest: string) => Promise<Array<unknown> | null>;
  getPageIndex?: (ref: unknown) => Promise<number>;
  getPage?: (pageNum: number) => Promise<{
    getViewport?: (params: { scale: number }) => {
      width?: number;
      height: number;
      convertToViewportPoint?: (x: number, y: number) => [number, number];
    };
  }>;
}


