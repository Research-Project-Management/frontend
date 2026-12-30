/**
 * templates.client.ts
 *
 * SDK client for browsing, previewing, instantiating, and deleting LaTeX templates.
 */

import { contractDeletePath, contractGetPath, contractPatchPath, contractPostPath } from '@/shared/lib/contract-api';
import { resolveSdkSpaceId } from './scope-port';

export type TemplateCategory =
  | 'journal'
  | 'conference'
  | 'book'
  | 'letter'
  | 'assignment'
  | 'poster'
  | 'presentation'
  | 'report'
  | 'cv'
  | 'thesis'
  | 'other';

/** Human-readable labels for the compact template UI. */
export const TEMPLATE_CATEGORY_LABELS: Record<TemplateCategory, string> = {
  journal: 'Journal article',
  conference: 'Conference paper',
  book: 'Book',
  letter: 'Letter',
  assignment: 'Assignment',
  poster: 'Poster',
  presentation: 'Presentation',
  report: 'Report',
  cv: 'CV / resume',
  thesis: 'Thesis',
  other: 'Other',
};

export type TemplateScope = 'personal' | 'project';

export type TemplateCompiler = 'pdflatex' | 'xelatex' | 'lualatex' | 'latex';

export interface TemplateSummary {
  id: string;
  slug: string;
  name: string;
  category: TemplateCategory;
  scope?: TemplateScope | null;
  isCustom: boolean;
  description: string | null;
  compiler: TemplateCompiler;
  texlive: string;
  mainFile: string;
  author: string | null;
  thumbnail: string | null;
  fileCount: number;
  tags: string[];
  spaceId: string | null;
  sourcePageId: string | null;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TemplateFileItem {
  path: string;
  type: 'DOC' | 'FILE';
  mimeType: string;
  sizeBytes: number;
  content?: string;
}

export interface TemplateDetail extends TemplateSummary {
  files: TemplateFileItem[];
}

export interface QueryTemplatesParams {
  category?: TemplateCategory;
  search?: string;
  spaceId?: string;
  limit?: number;
  offset?: number;
}

export interface PublishTemplateInput {
  pageId: string;
  name: string;
  category?: TemplateCategory;
  scope?: TemplateScope;
  description?: string;
  tags?: string[];
}

export interface UpdateTemplateInput {
  name?: string;
  category?: TemplateCategory;
  description?: string;
  tags?: string[];
}

export interface InstantiateTemplateResult {
  pageId: string;
  spaceId: string;
  isPersonal: boolean;
  rootDocId: string;
  title: string;
  compiler: string;
  texlive: string;
  mainFile: string;
  createdDocs: number;
  createdFiles: number;
}

const inFlight = new Map<string, Promise<unknown>>();

function assertTypedPromise<T>(_p: Promise<unknown>): asserts _p is Promise<T> {}

function coalesce<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const active = inFlight.get(key);
  if (active) {
    assertTypedPromise<T>(active);
    return active;
  }

  const task = fn().finally(() => {
    inFlight.delete(key);
  });
  inFlight.set(key, task);
  return task;
}

export const templatesApi = {
  list: (query?: QueryTemplatesParams): Promise<TemplateSummary[]> => {
    const params: Record<string, string> = {};
    if (query?.category) params.category = query.category;
    if (query?.search) params.search = query.search;
    if (query?.spaceId) params.spaceId = resolveSdkSpaceId(query.spaceId);
    if (query?.limit !== undefined) params.limit = String(query.limit);
    if (query?.offset !== undefined) params.offset = String(query.offset);

    const key = `list:${JSON.stringify(params)}`;
    return coalesce(key, async () => {
      const res = await contractGetPath('/api/v1/pages/templates', {}, { params }) as {
        templates: TemplateSummary[];
        total: number;
      };
      return Array.isArray(res?.templates) ? res.templates : [];
    });
  },

  getById: (id: string, spaceId?: string): Promise<TemplateDetail> => {
    const clean = id.trim();
    const cleanSpace = spaceId?.trim();
    const params = cleanSpace ? { spaceId: cleanSpace } : undefined;
    return coalesce(`detail:${clean}:${cleanSpace ?? ''}`, () =>
      contractGetPath('/api/v1/pages/templates/{id}', { id: clean } as never, params ? { params } : undefined) as Promise<TemplateDetail>,
    );
  },

  publish: (dto: PublishTemplateInput): Promise<TemplateDetail> =>
    contractPostPath('/api/v1/pages/templates', {}, dto as never) as Promise<TemplateDetail>,

  update: (id: string, dto: UpdateTemplateInput): Promise<TemplateSummary> =>
    contractPatchPath('/api/v1/pages/templates/{id}', { id: id.trim() } as never, dto as never) as Promise<TemplateSummary>,

  remove: (id: string): Promise<{ success: boolean }> =>
    contractDeletePath('/api/v1/pages/templates/{id}', { id } as never) as Promise<{ success: boolean }>,

  instantiate: (
    spaceId: string,
    templateId: string,
    opts?: { title?: string },
  ): Promise<InstantiateTemplateResult> => {
    const cleanTitle = opts?.title?.trim();
    return contractPostPath('/api/v1/spaces/{spaceId}/pages/templates/{templateId}/instantiate', { spaceId: resolveSdkSpaceId(spaceId), templateId } as never, (cleanTitle ? { title: cleanTitle } : {}) as never) as Promise<InstantiateTemplateResult>;
  },
};
