/**
 * docs.client.ts
 *
 * Document CRUD, child files, line updates, batch updater flushing, and workspace bootstrap sub-APIs.
 */

import {
  contractGetPath,
  contractPostPath,
  contractPutPath,
  contractPatchPath,
  contractDeletePath,
} from '@/shared/lib/contract-api';
import type { BffEnvelope } from '@/shared/types/bff.types';
import { resolveSdkSpaceId } from './scope-port';
import { flushYjsProviders } from '../realtime/provider-pool';
import { PageFileMapper, type RawPageFileRecord } from './doc-mapper';
import type {
  FlushResultDto,
  EditorBootstrapResponseDto,
} from './types/docs.types';
import type { Page, PageFile } from '@/features/editor/domain/types/core.types';

interface UpdatePageMetadataPayload {
  title?: string;
  description?: string;
  status?: string;
  compiler?: 'pdflatex' | 'xelatex' | 'lualatex' | 'latex';
  texlive?: string;
  spellLang?: string;
  rootDocId?: string;
}

export const docs = {
  getById: async (docId: string): Promise<Page> => {
    if (!docId) throw new Error('docId is required');
    const res = await contractGetPath('/api/v1/spaces/{spaceId}/pages/docs/{pageId}', { spaceId: resolveSdkSpaceId(), pageId: docId } as never) as { page: Page & { docContent?: string } };
    if (!res || !res.page) {
      throw new Error(`Document ${docId} not found`);
    }
    if (res.page.content === undefined && typeof res.page.docContent === 'string') {
      res.page.content = res.page.docContent;
    }
    return res.page;
  },

  updateContent: async (
    docId: string,
    content: string,
    options?: { expectedRev?: number; expectedVersion?: number; spaceId?: string },
  ): Promise<Page> => {
    if (!docId) throw new Error('docId is required');
    const payload = {
      content,
      ...(options?.expectedRev !== undefined ? { expectedRev: options.expectedRev } : {}),
      ...(options?.expectedVersion !== undefined ? { expectedVersion: options.expectedVersion } : {}),
    };
    const res = await contractPutPath('/api/v1/spaces/{spaceId}/pages/docs/{pageId}', { spaceId: resolveSdkSpaceId(options?.spaceId), pageId: docId } as never, payload as never) as { page: Page };
    return res.page;
  },

  updateThumbnail: async (docId: string, dataUrl: string): Promise<Page> => {
    if (!docId) throw new Error('docId is required');
    const res = await contractPutPath('/api/v1/spaces/{spaceId}/pages/docs/{pageId}/thumbnail', { spaceId: resolveSdkSpaceId(), pageId: docId } as never, { pdfThumbnail: dataUrl } as never, { silent: true }) as { page: Page };
    return res.page;
  },

  updateTitle: async (docId: string, title: string): Promise<Page> => {
    if (!docId) throw new Error('docId is required');
    const res = await contractPutPath('/api/v1/spaces/{spaceId}/pages/docs/{pageId}', { spaceId: resolveSdkSpaceId(), pageId: docId } as never, { title } as never) as { page: Page };
    return res.page;
  },

  delete: async (docId: string): Promise<void> => {
    if (!docId) return;
    await contractDeletePath('/api/v1/spaces/{spaceId}/pages/docs/{pageId}', { spaceId: resolveSdkSpaceId(), pageId: docId } as never);
  },

  restore: async <TPage = Page>(docId: string): Promise<TPage> => {
    if (!docId) throw new Error('docId is required');
    const res = await contractPostPath('/api/v1/spaces/{spaceId}/pages/docs/{pageId}/restore', { spaceId: resolveSdkSpaceId(), pageId: docId } as never, undefined) as { page: TPage };
    return res.page;
  },

  purge: async (docId: string): Promise<{ success: boolean; purgedPageId: string }> => {
    if (!docId) throw new Error('docId is required');
    return await contractDeletePath('/api/v1/spaces/{spaceId}/pages/docs/{pageId}/permanent', { spaceId: resolveSdkSpaceId(), pageId: docId } as never) as { success: boolean; purgedPageId: string };
  },

  duplicate: async (docId: string): Promise<Page> => {
    if (!docId) throw new Error('docId is required');
    const res = await contractPostPath('/api/v1/spaces/{spaceId}/pages/docs/{pageId}/duplicate', { spaceId: resolveSdkSpaceId(), pageId: docId } as never, undefined) as { page: Page };
    return res.page;
  },

  duplicatePage: async <TPage = Page>(
    docId: string,
    options?: { mapPage?: (page: TPage) => TPage },
  ) => {
    if (!docId) throw new Error('docId is required');
    const res = await contractPostPath('/api/v1/spaces/{spaceId}/pages/docs/{pageId}/duplicate', { spaceId: resolveSdkSpaceId(), pageId: docId } as never, undefined) as {
      page: TPage;
      mainFile?: { id: string; [key: string]: unknown } | string | null;
      rootPageId?: string;
      mainFileId?: string | null;
    };
    return options?.mapPage ? { ...res, page: options.mapPage(res.page) } : res;
  },

  updateMetadata: async <TPage = Page>(
    pageId: string,
    data: UpdatePageMetadataPayload,
  ): Promise<TPage> => {
    if (!pageId) throw new Error('pageId is required');
    const res = await contractPatchPath('/api/v1/spaces/{spaceId}/pages/docs/{pageId}/metadata', { spaceId: resolveSdkSpaceId(), pageId } as never, data as never) as { page?: TPage } & TPage;
    return (res && typeof res === 'object' && 'page' in res && res.page ? res.page : res);
  },

  listSpacePages: async <TPage = Page>(
    spaceId: string,
    status?: string,
    search?: string,
  ): Promise<TPage[]> => {
    const params: Record<string, string> = {};
    if (status && status !== 'all') params.status = status;
    if (search && search.trim()) params.search = search.trim();
    const res = await contractGetPath('/api/v1/spaces/{spaceId}/pages/docs', { spaceId: resolveSdkSpaceId(spaceId) } as never, { params }) as { pages: TPage[]; total?: number; isEmpty?: boolean };
    return res?.pages ?? [];
  },

  createSpacePage: async <TPage extends { id?: string } = Page>(
    input: {
      spaceId: string;
      title: string;
      content?: unknown;
      status?: string;
      labelIds?: string[];
    },
    options?: { mapPage?: (page: TPage) => TPage },
  ) => {
    const res = await contractPostPath('/api/v1/spaces/{spaceId}/pages/docs', { spaceId: resolveSdkSpaceId(input.spaceId) } as never, {
      title: input.title,
      content: input.content,
      status: input.status,
      labelIds: input.labelIds,
    } as never) as { page: TPage; mainFile?: { id: string; [key: string]: unknown } | string | null };
    const mainFile = res.mainFile || null;
    const mainFileId =
      typeof mainFile === 'object' && mainFile !== null
        ? mainFile.id || null
        : typeof mainFile === 'string'
          ? mainFile
          : null;
    return {
      page: options?.mapPage ? options.mapPage(res.page) : res.page,
      mainFile,
      rootPageId: res.page?.id || '',
      mainFileId,
    };
  },

  getTrash: async <TPage = Page>(spaceId: string): Promise<TPage[]> => {
    const res = await contractGetPath('/api/v1/spaces/{spaceId}/pages/trash', { spaceId: resolveSdkSpaceId(spaceId) } as never) as { pages: TPage[]; total?: number };
    return res?.pages ?? [];
  },

  replaceLabels: (spaceId: string, pageId: string, labelIds: string[]) => {
    return contractPutPath('/api/v1/spaces/{spaceId}/pages/docs/{pageId}/labels', { spaceId: resolveSdkSpaceId(spaceId), pageId } as never, { labelIds } as never) as Promise<{ labels: Array<{ id: string; name: string; color: string }> }>;
  },

  getFiles: async (docId: string): Promise<PageFile[]> => {
    if (!docId) return [];
    try {
      const res = await contractGetPath('/api/v1/spaces/{spaceId}/pages/docs/{pageId}/files', { spaceId: resolveSdkSpaceId(), pageId: docId } as never, { silent: true }) as { files: RawPageFileRecord[] };
      return PageFileMapper.toDomainList(res?.files, {
        defaultPageId: docId,
        defaultTitle: 'untitled.tex',
        includePath: true,
      });
    } catch {
      return [];
    }
  },

  createChildFile: async ({
    parentPageId,
    title,
    content,
    spaceId,
  }: {
    parentPageId: string;
    title: string;
    content?: string;
    spaceId?: string;
  }): Promise<PageFile> => {
    const res = await contractPostPath('/api/v1/spaces/{spaceId}/pages/docs/{pageId}/files', { spaceId: resolveSdkSpaceId(spaceId), pageId: parentPageId } as never, { title, content: content || '' } as never) as { file?: RawPageFileRecord; files?: RawPageFileRecord[] } & Partial<RawPageFileRecord>;
    const node = res.file || (Array.isArray(res.files) ? res.files[0] : res);
    return PageFileMapper.toDomain(node, {
      defaultPageId: parentPageId,
      defaultTitle: title,
      fallbackContent: content || '',
    });
  },

  syncIncremental: async (
    rootDocId: string,
    dirtyFileIds: string[],
    forceAll?: boolean,
  ): Promise<{ synced: string[] }> => {
    return await contractPostPath('/api/v1/spaces/{spaceId}/pages/docs/{rootPageId}/sync-incremental', { spaceId: resolveSdkSpaceId(), rootPageId: rootDocId } as never, { dirtyFileIds, forceAll } as never) as { synced: string[] };
  },

  getProjectDocs: async (projectId: string, status?: string, search?: string): Promise<Page[]> => {
    const params: Record<string, string> = {};
    if (status && status !== 'all') params.status = status;
    if (search) params.search = search;
    try {
      const res = await contractGetPath('/api/v1/spaces/{spaceId}/pages/docs', { spaceId: resolveSdkSpaceId(projectId) } as never, { params }) as { pages: Page[] };
      return res.pages || [];
    } catch {
      return [];
    }
  },
};

export const updater = {
  flushProject: async (
    projectId: string,
    force = false,
  ): Promise<FlushResultDto> => {
    const localFlushedCount = flushYjsProviders(projectId);
    try {
      const serverFlush = await contractPostPath('/api/v1/spaces/{spaceId}/pages/updater/flush', { spaceId: resolveSdkSpaceId(projectId) } as never, { force } as never) as FlushResultDto & { flushedDocsCount?: number; flushedDocs?: number };
      const serverCount = serverFlush?.flushedDocsCount ?? serverFlush?.flushedDocCount ?? serverFlush?.flushedDocs ?? 0;
      const totalCount = Math.max(localFlushedCount, serverCount);
      return {
        ...serverFlush,
        flushed: true,
        flushedDocCount: totalCount,
        flushedDocsCount: totalCount,
      };
    } catch {
      return {
        flushed: false,
        flushedDocCount: localFlushedCount,
        flushedDocsCount: localFlushedCount,
      };
    }
  },
};

export const bootstrap = {
  getEditorBootstrap: async (
    id: string,
    options?: {
      fileId?: string | null;
      isProjectRoute?: boolean;
      spaceId?: string | null;
      signal?: AbortSignal;
    },
  ): Promise<EditorBootstrapResponseDto> => {
    if (!id) {
      throw new Error('Workspace or page ID is required for editor bootstrap');
    }
    const spaceSegment = options?.spaceId?.trim() || (options?.isProjectRoute ? id : 'personal');
    const params: Record<string, string> = {};
    if (!options?.isProjectRoute) {
      params.pageId = id;
    }
    if (options?.fileId) {
      params.fileId = options.fileId;
    }
    const envelope = await contractGetPath('/api/v1/bff/web/spaces/{spaceId}/editor-bootstrap', { spaceId: resolveSdkSpaceId(spaceSegment) } as never, {
      params,
      signal: options?.signal,
    }) as BffEnvelope<EditorBootstrapResponseDto>;
    return envelope.data;
  },
};
