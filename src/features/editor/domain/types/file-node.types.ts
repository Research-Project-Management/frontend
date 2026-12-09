/**
 * file-node.types.ts
 *
 * Domain-owned shape of an Editor virtual file/folder tree node. The SDK layer
 * imports and re-exports this type so that `domain/` never depends on `sdk/`.
 */

export interface EditorFileNode {
  id: string;
  nodeId?: string;
  filename: string;
  path?: string;
  size?: number;
  mimeType?: string;
  isFolder: boolean;
  nodeType?: 'FOLDER' | 'DOC' | 'FILE';
  spaceId?: string | null;
  pageId?: string | null;
  projectId?: string | null;
  docId?: string | null;
  fileId?: string | null;
  isRootDoc?: boolean;
  parentId?: string | null;
  sortOrder?: number;
  url?: string;
  createdAt?: string;
  updatedAt?: string;
}
