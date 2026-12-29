/**
 * structure.client.ts
 *
 * Project hierarchy, folder tree nodes, root document management, and node mappers.
 */

import {
  contractGetPath,
  contractPostPath,
  contractPatchPath,
  contractDeletePath,
} from '@/shared/lib/contract-api';
import { buildFilestoreStreamUrl } from './base';
import { normalizeVirtualPath } from '@/features/editor/domain/document/document-naming';
import { getSdkPageScopeState, resolveSdkSpaceId } from './scope-port';
import type {
  StructureNodeDto,
  ProjectOutlineResponseDto,
  ProjectSymbolsResponseDto,
} from './types/structure.types';
import type { EditorFileNode } from '@/features/editor/domain/types/file-node.types';
import type { PageFile } from '@/features/editor/domain/types/core.types';

export type {
  EditorFileNode,
  StructureNodeDto,
  ProjectOutlineResponseDto,
  ProjectSymbolsResponseDto,
};

export function mapStructureNodesToFileNodes(
  nodes: StructureNodeDto[],
  targetId: string,
): EditorFileNode[] {
  if (!Array.isArray(nodes)) return [];
  const pageState = getSdkPageScopeState();
  const storeContext = {
    spaceId: pageState?.spaceId,
    rootPageId: pageState?.rootPageId || pageState?.parentPageId || undefined,
  };
  return nodes.map((n) => {
    const rawUpper = n.type?.toUpperCase();
    const upperType: 'FOLDER' | 'DOC' | 'FILE' =
      rawUpper === 'FOLDER' || rawUpper === 'DOC' ? rawUpper : 'FILE';
    const isFolder = upperType === 'FOLDER';
    const isFileAsset = upperType === 'FILE';
    const normalizedPath = normalizeVirtualPath(n.path || n.name) || n.name;
    const resolvedSpaceId = n.spaceId ?? n.projectId ?? null;
    const resolvedPageId = n.pageId ?? n.projectId ?? targetId ?? null;
    return {
      id: n.id,
      nodeId: n.id,
      spaceId: resolvedSpaceId ?? targetId ?? null,
      pageId: resolvedPageId,
      projectId: n.projectId ?? null,
      filename: n.name,
      path: normalizedPath,
      isFolder,
      nodeType: upperType,
      docId: n.docId ?? null,
      fileId: n.fileId ?? null,
      isRootDoc: Boolean(n.isRootDoc),
      parentId: n.parentId ?? null,
      sortOrder: n.sortOrder,
      size: n.sizeBytes,
      ...(isFileAsset
        ? {
            url: buildFilestoreStreamUrl(
              resolvedSpaceId || targetId,
              n.fileId || n.id,
              n.pageId || undefined,
              {
                spaceId: storeContext.spaceId || undefined,
                rootPageId: storeContext.rootPageId,
              },
            ),
          }
        : {}),
      createdAt: n.createdAt,
      updatedAt: n.updatedAt,
    };
  });
}

export function mapStructureNodesToPageFiles(
  nodes: StructureNodeDto[],
  pageId: string,
): PageFile[] {
  if (!Array.isArray(nodes)) return [];
  return nodes
    .filter((n) => n.type?.toUpperCase() === 'DOC')
    .map((n) => {
      const cleanName =
        (n.path ? n.path.replace(/^\/+/, '') : '') || n.name || 'main.tex';
      return {
        id: n.docId || n.id,
        title: cleanName,
        path: n.path,
        content: '',
        pageId,
        projectId: n.projectId,
        ...(typeof n.rev === 'number' ? { rev: n.rev } : {}),
        ...(n.hash !== undefined ? { hash: n.hash } : {}),
        ...(typeof n.sizeBytes === 'number' ? { sizeBytes: n.sizeBytes } : {}),
        createdAt: n.createdAt,
        updatedAt: n.updatedAt,
      };
    });
}

function resolveStructureRoute(
  spaceOrPageId: string,
  explicitPageId?: string,
): { pageId?: string } {
  const argId = spaceOrPageId?.trim() || '';
  const explicitPage = explicitPageId?.trim() || undefined;
  const scope = getSdkPageScopeState();
  const storeSpaceId =
    scope?.projectId?.trim() ||
    scope?.spaceId?.trim() ||
    scope?.currentPage?.projectId?.trim() ||
    scope?.currentPage?.spaceId?.trim() ||
    '';
  const storePageId =
    scope?.rootPageId?.trim() ||
    scope?.parentPageId?.trim() ||
    scope?.currentPage?.id?.trim() ||
    '';

  if (explicitPage && argId && argId !== explicitPage) {
    return {
      pageId: explicitPage,
    };
  }

  if (storeSpaceId && storeSpaceId !== argId) {
    return {
      pageId: explicitPage || argId || storePageId || undefined,
    };
  }

  if (storeSpaceId && storeSpaceId === argId) {
    return {
      pageId:
        explicitPage ||
        (storePageId && storePageId !== storeSpaceId ? storePageId : undefined),
    };
  }

  return {
    pageId: explicitPage || argId || undefined,
  };
}

export const structure = {
  getSymbols: async (pageId: string): Promise<ProjectSymbolsResponseDto | null> => {
    if (!pageId) return null;
    const { pageId: resolvedPageId } = resolveStructureRoute(pageId);
    try {
      return await contractGetPath('/api/v1/spaces/{spaceId}/pages/structure/symbols', { spaceId: resolveSdkSpaceId(pageId) } as never, { params: { pageId: resolvedPageId }, silent: true }) as ProjectSymbolsResponseDto;
    } catch {
      return null;
    }
  },

  getOutline: async (
    projectId: string,
    params?: { filePath?: string; docId?: string; pageId?: string; content?: string },
  ): Promise<ProjectOutlineResponseDto> => {
    const targetId = params?.pageId || projectId;
    if (!targetId) {
      return { rootDocPath: null, entries: [], tree: [] };
    }
    const { pageId: resolvedPageId } = resolveStructureRoute(
      projectId || targetId,
      params?.pageId,
    );
    try {
      if (params?.content !== undefined) {
        return await contractPostPath('/api/v1/spaces/{spaceId}/pages/structure/outline', { spaceId: resolveSdkSpaceId(projectId) } as never, {
            ...params,
            ...(resolvedPageId ? { pageId: resolvedPageId } : {}),
          } as never, { silent: true }) as ProjectOutlineResponseDto;
      }
      const query: Record<string, string> = {};
      if (params?.filePath) query.filePath = params.filePath;
      if (params?.docId) query.docId = params.docId;
      if (resolvedPageId) query.pageId = resolvedPageId;
      return await contractGetPath('/api/v1/spaces/{spaceId}/pages/structure/outline', { spaceId: resolveSdkSpaceId(projectId) } as never, { params: query, silent: true }) as ProjectOutlineResponseDto;
    } catch {
      return { rootDocPath: null, entries: [], tree: [] };
    }
  },

  getNodeById: async (pageId: string, nodeId: string): Promise<StructureNodeDto | null> => {
    if (!pageId || !nodeId) return null;
    const { pageId: resolvedPageId } = resolveStructureRoute(pageId);
    try {
      return await contractGetPath('/api/v1/spaces/{spaceId}/pages/structure/nodes/{nodeId}', { spaceId: resolveSdkSpaceId(pageId), nodeId } as never, { params: { pageId: resolvedPageId }, silent: true }) as StructureNodeDto;
    } catch {
      return null;
    }
  },

  createNode: async (pageId: string, dto: Partial<StructureNodeDto> & { name: string; content?: string }) => {
    const { pageId: resolvedPageId } = resolveStructureRoute(pageId);
    return await contractPostPath('/api/v1/spaces/{spaceId}/pages/structure/nodes', { spaceId: resolveSdkSpaceId(pageId) } as never, {
      ...dto,
      ...(resolvedPageId ? { pageId: resolvedPageId } : {}),
      type: typeof dto?.type === 'string' ? dto.type.toUpperCase() : (dto?.type || 'DOC'),
    } as never);
  },

  moveNode: async (
    pageId: string,
    nodeId: string,
    dto: { parentId?: string | null; destParentId?: string | null; destPath?: string; sortOrder?: number; [key: string]: unknown },
  ) => {
    const { pageId: resolvedPageId } = resolveStructureRoute(pageId);
    const payload = {
      ...dto,
      ...(dto.destParentId === undefined && dto.parentId !== undefined
        ? { destParentId: dto.parentId }
        : {}),
    };
    return await contractPatchPath('/api/v1/spaces/{spaceId}/pages/structure/nodes/{nodeId}/move', { spaceId: resolveSdkSpaceId(pageId), nodeId } as never, payload as never);
  },

  renameNode: async (pageId: string, nodeId: string, dto: { name: string; [key: string]: unknown }) => {
    const { pageId: resolvedPageId } = resolveStructureRoute(pageId);
    return await contractPatchPath('/api/v1/spaces/{spaceId}/pages/structure/nodes/{nodeId}/rename', { spaceId: resolveSdkSpaceId(pageId), nodeId } as never, dto as never);
  },

  deleteNode: async (pageId: string, nodeId: string) => {
    const { pageId: resolvedPageId } = resolveStructureRoute(pageId);
    return await contractDeletePath('/api/v1/spaces/{spaceId}/pages/structure/nodes/{nodeId}', { spaceId: resolveSdkSpaceId(pageId), nodeId } as never, undefined, { params: { pageId: resolvedPageId } });
  },

  setRootDoc: async (pageId: string, nodeId: string): Promise<StructureNodeDto> => {
    const { pageId: resolvedPageId } = resolveStructureRoute(pageId);
    return await contractPostPath('/api/v1/spaces/{spaceId}/pages/structure/root-doc/{nodeId}', { spaceId: resolveSdkSpaceId(pageId), nodeId } as never, undefined, { params: { pageId: resolvedPageId } }) as StructureNodeDto;
  },

  getProjectFiles: async (pageId: string, parentId?: string | null): Promise<EditorFileNode[]> => {
    if (!pageId) return [];
    const { pageId: resolvedPageId } = resolveStructureRoute(pageId);
    try {
      const nodes = await contractGetPath('/api/v1/spaces/{spaceId}/pages/structure/nodes', { spaceId: resolveSdkSpaceId(pageId) } as never, { params: { parentId: parentId ?? undefined, pageId: resolvedPageId }, silent: true }) as StructureNodeDto[];
      if (Array.isArray(nodes)) {
        return mapStructureNodesToFileNodes(nodes, pageId);
      }
    } catch {
      return [];
    }
    return [];
  },

  getPageFiles: async (pageId: string, parentId?: string | null): Promise<EditorFileNode[]> => {
    return structure.getProjectFiles(pageId, parentId);
  },

  createFolder: async (pageId: string, name: string, parentId?: string | null) => {
    const { pageId: resolvedPageId } = resolveStructureRoute(pageId);
    return await contractPostPath('/api/v1/spaces/{spaceId}/pages/structure/nodes', { spaceId: resolveSdkSpaceId(pageId) } as never, {
      name,
      type: 'FOLDER',
      parentId: parentId ?? null,
      ...(resolvedPageId ? { pageId: resolvedPageId } : {}),
    } as never);
  },
};
