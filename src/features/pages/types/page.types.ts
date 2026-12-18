export type PageStatus = 'draft' | 'ready' | 'archived';

export type WritingDocumentType =
  | 'manuscript'
  | 'thesis'
  | 'report'
  | 'research_note'
  | 'project_document'
  | 'other';

export const WRITING_DOCUMENT_TYPE_LABELS: Record<WritingDocumentType, string> = {
  manuscript: 'Manuscript',
  thesis: 'Thesis / Dissertation',
  report: 'Research report',
  research_note: 'Research note',
  project_document: 'Project document',
  other: 'Other',
};
export const WRITING_DOCUMENT_TYPE_UNCLASSIFIED_LABEL = 'Not classified';

export type PagesViewMode = 'grid' | 'list';

export interface PageLabelItem {
  id: string;
  name: string;
  color?: string;
}

export interface PageAuthor {
  id?: string;
  name?: string;
  email?: string;
  avatar?: string;
}

export interface Page {
  id: string;
  title: string;
  description?: string;
  content?: unknown;
  status?: PageStatus;
  documentType?: WritingDocumentType | null;
  thumbnail?: string;
  pdfThumbnail?: string;
  labels?: Array<PageLabelItem | string>;
  createdAt?: string;
  updatedAt?: string;
  deletedAt?: string | null;
  spaceId?: string;
  isPersonal?: boolean;
  mainFileId?: string | null;
  mainFile?: string | { id: string; title?: string };
  author?: PageAuthor;
}

export interface CreatePageInput {
  spaceId: string;
  title: string;
  content?: string;
  status?: PageStatus;
  labelIds?: string[];
}

export interface CreatePageResponse {
  page: Page;
  mainFile?: { id: string; [key: string]: unknown } | string | null;
  rootPageId: string;
  mainFileId: string | null;
}

