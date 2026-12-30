/**
 * core.types.ts
 *
 * Core document & page domain models, UX validation schemas, and inferred DTOs.
 */

import { z } from 'zod';

export const createFileSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'File name is required')
    .max(255, 'File name is too long')
    .refine((name) => !name.includes('\\'), 'Backslashes are not allowed in file names'),
  content: z.string().optional(),
});

// UX prefilter allowing Unicode (e.g. Vietnamese) letters/digits; backend SafePath enforces security.
const SAFE_FOLDER_SEGMENT_REGEX = /^[\p{L}\p{N}._ -]+$/u;

export const createFolderSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Folder name is required')
    .max(255, 'Folder name is too long')
    .refine((name) => !name.includes('\\'), 'Backslashes are not allowed in folder names')
    .transform((val) =>
      val
        .trim()
        .replace(/\\/g, '/')
        .replace(/^(\.\/+|\/+)/, '')
        .replace(/\/+/g, '/')
        .replace(/\/+$/, '')
        .trim(),
    )
    .refine(
      (val) => {
        if (!val) return false;
        const segments = val.split('/');
        return segments.every(
          (seg) =>
            seg.length > 0 &&
            seg !== '.' &&
            seg !== '..' &&
            SAFE_FOLDER_SEGMENT_REGEX.test(seg),
        );
      },
      'Folder name contains invalid path segments',
    ),
});

export const renameItemSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(255, 'Name is too long')
    .refine((name) => !name.includes('\\'), 'Backslashes are not allowed in names'),
});

export type DocumentContent =
  | string
  | {
      source?: string;
      text?: string;
      content?: string;
    };

type PageStatus = 'draft' | 'ready' | 'archived';

interface PageAuthor {
  id: string;
  name: string;
  avatar?: string;
  email?: string;
}

interface PageProjectContext {
  id: string;
  name: string;
}

export interface AssetInfo {
  id?: string;
  url?: string;
  filename: string;
  size?: number;
  mimeType?: string;
}

export interface NodeTreeItem {
  id: string;
  title: string;
  slug?: string | null;
  icon?: string | null;
  rank: number;
  status: string;
  isLocked: boolean;
  parentPageId: string | null;
  mainFileId: string | null;
  projectId: string;
  createdAt: string;
  updatedAt: string;
  children?: NodeTreeItem[];
}

export interface Page {
  id: string;
  title: string;
  path?: string;
  content?: DocumentContent;
  status?: PageStatus;
  projectId?: string | PageProjectContext;
  spaceId?: string;
  rev?: number;
  version?: number;
  hash?: string | null;
  sizeBytes?: number;
  author?: PageAuthor;
  views?: number;
  lastAccessedAt?: string;
  createdAt?: string;
  updatedAt?: string;
  parentPage?: string | null;
  mainFile?: string | { id: string; title?: string } | Page | null;
  mainFileId?: string | null;
  rootPageId?: string | null;
  thumbnail?: string | null;
  pdfThumbnail?: string | null;
}

export interface PageFile {
  id: string;
  title: string;
  path?: string;
  content?: string;
  pageId: string;
  projectId?: string | PageProjectContext;
  spaceId?: string;
  rev?: number;
  version?: number;
  hash?: string | null;
  sizeBytes?: number;
  createdAt?: string;
  updatedAt?: string;
  deletedAt?: string | null;
  url?: string;
}

/**
 * Safely extracts a string spaceId/projectId from a Page, PageFile, PageProjectContext, or raw string.
 */
export function extractProjectId(doc?: unknown): string | undefined {
  if (!doc) return undefined;
  if (typeof doc === 'string') return doc;
  if (typeof doc !== 'object') return undefined;
  if ('projectId' in doc && doc.projectId) {
    if (typeof doc.projectId === 'string') return doc.projectId;
    if (typeof doc.projectId === 'object' && 'id' in doc.projectId && typeof doc.projectId.id === 'string') {
      return doc.projectId.id;
    }
    return undefined;
  }
  if ('spaceId' in doc && typeof doc.spaceId === 'string' && doc.spaceId) {
    return doc.spaceId;
  }
  if (
    'id' in doc &&
    typeof doc.id === 'string' &&
    !('title' in doc) &&
    !('content' in doc) &&
    !('status' in doc) &&
    !('files' in doc) &&
    !('rootDocId' in doc) &&
    !('pageId' in doc)
  ) {
    return doc.id;
  }
  return undefined;
}

/**
 * Canonical Space extractor: prefers the authoritative `spaceId` and only
 * falls back to `projectId` for legacy payloads that have no `spaceId`.
 */
export function extractSpaceId(
  doc?:
    | Page
    | PageFile
    | PageProjectContext
    | { id?: string; spaceId?: string; projectId?: string | PageProjectContext }
    | string
    | null,
): string | undefined {
  if (!doc) return undefined;
  if (typeof doc === 'string') return doc;
  if ('spaceId' in doc && typeof doc.spaceId === 'string' && doc.spaceId) {
    return doc.spaceId;
  }
  return extractProjectId(doc);
}

/**
 * Safely extracts raw string LaTeX or text content from DocumentContent union or nested object.
 */
export function extractDocumentContentString(content?: unknown): string {
  if (!content) return '';
  if (typeof content === 'string') return content;
  if (typeof content === 'object') {
    const c = content as { source?: string; text?: string; content?: string; lines?: string[] };
    if (typeof c.source === 'string') return c.source;
    if (typeof c.text === 'string') return c.text;
    if (typeof c.content === 'string') return c.content;
    if (Array.isArray(c.lines)) return c.lines.join('\n');
  }
  return '';
}

export {
  newFileModalSchema,
  type NewFileModalFormValues,
  libraryBibtexModalSchema,
  type LibraryBibtexModalFormValues,
  figureWizardSchema,
  type FigureWizardFormValues,
  pushChangesSchema,
  type PushChangesFormValues,
  linkRepoSchema,
  type LinkRepoFormValues,
  createRepoSchema,
  type CreateRepoFormValues,
  projectRenameSchema,
  type ProjectRenameInput,
} from './forms.types';
