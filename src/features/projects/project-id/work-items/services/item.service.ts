/**
 * Unified WorkItem API Client
 * Consolidated gateway for all Work Item network operations.
 * Replaces 12 fragmented shallow service files with a single cohesive, strongly-typed API.
 */

import {
  contractGetPath,
  contractPostPath,
  contractPutPath,
  contractDeletePath,
} from '@/shared/lib/contract-api';
import { resolveCanonicalSpaceId } from '@/shared/lib/space-scope';
import type {
  Item,
  CreateItemInput,
  UpdateItemInput,
  ReorderItemInput,
  BulkUpdateItemInput,
  CreateSubItemInput,
  ProjectItemsData,
  State,
  StateGroup,
  ProjectMember,
  Relation,
  Label,
  ActivityLog,
  Attachment,
  Attachments,
  AttachPageItem,
  AttachPaperItem,
  AttachFileItem,
  AttachLinkItem,
  AttachPageInput,
  AttachPaperInput,
  AttachFileInput,
  AttachLinkInput,
  RelationType,
  ServerCpmAnalysisDto,
} from '@/features/projects/project-id/work-items/types/item.types';

// ── Types ───────────────────────────────────────────────────────────────────

export interface CreateStateInput {
  name: string;
  color?: string;
  icon?: string;
  group: StateGroup;
  sequence?: number;
  isDefault?: boolean;
  description?: string;
}

export interface UpdateStateInput {
  name?: string;
  color?: string;
  icon?: string;
  group?: StateGroup;
  sequence?: number;
  isDefault?: boolean;
  description?: string;
}

export interface ReorderStateItem {
  id: string;
  sequence?: number;
  group?: StateGroup;
  title?: string;
  accentColor?: string;
}

export interface AddRelationInput {
  targetId?: string;
  targetWorkItemId?: string;
  type: RelationType;
}

export interface RelationResponse {
  success: boolean;
  message: string;
  relations?: Relation[];
}

export interface AssignmentResponse {
  workItem: Item;
  previousAssigneeId: string | null;
  newAssigneeId: string | null;
}

export interface AssigneeListResponse {
  assignees: Array<{
    id: string;
    name: string | null;
    email: string | null;
    avatar: string | null;
  }>;
  primaryAssigneeId: string | null;
}

export interface ArchivedItemsResponse {
  workItems: Item[];
  counts?: { workItems: number; total: number };
  pagination?: { workItems: { nextCursor: string | null; hasMore: boolean } };
}

// ── Helpers ─────────────────────────────────────────────────────────────────

export interface WorkItemApprovalRequestSummary {
  id: string;
  status: 'pending' | 'approved' | 'changes_requested' | 'rejected';
  fromStateId: string;
  toStateId: string;
}

export interface WorkItemMutationResponse {
  workItem: Item;
  requiresApproval?: boolean;
  approvalRequest?: WorkItemApprovalRequestSummary | null;
}

function normalizeWorkItemPayload(
  data: CreateItemInput | UpdateItemInput,
): Record<string, unknown> {
  const {
    parentId,
    parentItemId,
    parentWorkItemId,
    spaceId: _spaceId,
    assignee,
    ...rest
  } = data;

  const canonicalParentId =
    parentWorkItemId !== undefined
      ? parentWorkItemId
      : parentId !== undefined
        ? parentId
        : parentItemId;

  return {
    ...rest,
    ...(canonicalParentId !== undefined
      ? { parentWorkItemId: canonicalParentId }
      : {}),
    ...(assignee !== undefined
      ? {
          assignee:
            typeof assignee === 'string' ? assignee : assignee?.id,
        }
      : {}),
  };
}

const unwrapItem = (res: unknown): WorkItemMutationResponse => {
  if (!res || typeof res !== 'object' || !('workItem' in res)) {
    throw new Error('Invalid work-item response: missing workItem');
  }
  const obj = res as Record<string, unknown>;
  const rawItem = obj.workItem;
  if (!rawItem || typeof rawItem !== 'object') {
    throw new Error('Invalid work-item response: workItem is missing');
  }
  return {
    workItem: rawItem as Item,
    requiresApproval: obj.requiresApproval === true,
    approvalRequest:
      obj.approvalRequest && typeof obj.approvalRequest === 'object'
        ? (obj.approvalRequest as WorkItemApprovalRequestSummary)
        : null,
  };
};

// ── Unified API Client ──────────────────────────────────────────────────────

export const workItemApi = {
  // ── 1. Items (Core CRUD, Ranking, Hierarchy) ──────────────────────────────
  items: {
    getProjectItems: async (
      projectId: string,
      params?: Record<string, string | string[] | number | boolean | undefined>,
    ): Promise<ProjectItemsData> => {
      const res = await contractGetPath<'/api/v1/spaces/{spaceId}/work-items', Item[]>(
        '/api/v1/spaces/{spaceId}/work-items',
        { spaceId: resolveCanonicalSpaceId(projectId) } as never,
        { params: params as Record<string, string | number | boolean | undefined> },
      );
      return {
        items: res,
        columns: [],
      };
    },

    getItems: async (): Promise<Item[]> => {
      return contractGetPath<'/api/v1/work-items', Item[]>('/api/v1/work-items', {});
    },

    getById: async (id: string): Promise<{ workItem: Item }> =>
      unwrapItem(await contractGetPath('/api/v1/work-items/{workItemId}', { workItemId: id } as never) as { workItem: Item }),

    create: async ({ projectId, ...data }: CreateItemInput & { projectId: string }): Promise<{ workItem: Item }> =>
      unwrapItem(await contractPostPath('/api/v1/spaces/{spaceId}/work-items', { spaceId: resolveCanonicalSpaceId(projectId) } as never, normalizeWorkItemPayload(data) as never) as { workItem: Item }),

    update: async ({
      id,
      workItemId,
      projectId,
      ...data
    }: { id?: string; workItemId?: string; projectId?: string } & UpdateItemInput): Promise<WorkItemMutationResponse> => {
      const targetId = id || workItemId || '';
      return unwrapItem(await contractPutPath('/api/v1/work-items/{workItemId}', { workItemId: targetId } as never, normalizeWorkItemPayload(data) as never, { params: projectId ? { spaceId: resolveCanonicalSpaceId(projectId) } : undefined }) as { workItem: Item });
    },

    delete: (id: string) =>
      contractDeletePath('/api/v1/work-items/{workItemId}', { workItemId: id } as never),

    duplicate: async ({
      id,
      workItemId,
      itemId,
      projectId,
    }: { id?: string; workItemId?: string; itemId?: string; projectId: string }): Promise<{ workItem: Item }> => {
      const targetId = id || workItemId || itemId || '';
      return unwrapItem(
        await contractPostPath('/api/v1/work-items/{workItemId}/duplicate', { workItemId: targetId } as never, {
          destinationSpaceId: resolveCanonicalSpaceId(projectId),
        } as never) as { workItem: Item; message?: string },
      );
    },

    createChild: async (id: string, data: CreateSubItemInput): Promise<{ workItem: Item }> =>
      unwrapItem(await contractPostPath('/api/v1/work-items/{workItemId}/children', { workItemId: id } as never, data as never) as { workItem: Item }),

    convertToRoot: async (id: string): Promise<{ workItem: Item }> =>
      unwrapItem(await contractPostPath('/api/v1/work-items/{workItemId}/convert-to-root', { workItemId: id } as never, undefined) as { workItem: Item; message?: string }),

    reorder: ({
      id,
      workItemId,
      columnId,
      rank,
    }: ReorderItemInput) => {
      const targetId = id || workItemId || '';
      const payload = { workItemId: targetId, columnId, rank };
      return contractPutPath('/api/v1/work-items/{workItemId}/reorder', { workItemId: targetId } as never, payload as never) as Promise<{ message: string }>;
    },

    bulkUpdate: ({
      ids,
      itemIds,
      workItemIds,
      data,
      spaceId,
    }: BulkUpdateItemInput) => {
      if (!spaceId) {
        throw new Error('spaceId is required for bulk work-item update');
      }
      const targetIds = ids || itemIds || workItemIds || [];
      const payload = { workItemIds: targetIds, data };
      return contractPutPath('/api/v1/spaces/{spaceId}/work-items/bulk', { spaceId: resolveCanonicalSpaceId(spaceId) } as never, payload as never) as Promise<{ message: string; count: number }>;
    },

    bulkDelete: ({
      ids,
      itemIds,
      workItemIds,
      spaceId,
    }: { ids?: string[]; itemIds?: string[]; workItemIds?: string[]; spaceId?: string }) => {
      if (!spaceId) {
        throw new Error('spaceId is required for bulk work-item delete');
      }
      const targetIds = ids || itemIds || workItemIds || [];
      const canonicalSpaceId = resolveCanonicalSpaceId(spaceId);
      const payload = { workItemIds: targetIds, spaceId: canonicalSpaceId };
      return contractPostPath('/api/v1/spaces/{spaceId}/work-items/bulk-delete', { spaceId: canonicalSpaceId } as never, payload as never);
    },
  },

  // ── 2. Workflow States (Kanban Columns) ────────────────────────────────────
  states: {
    getStates: async (projectId: string): Promise<State[]> => {
      const res = await contractGetPath<'/api/v1/spaces/{spaceId}/states', { states: State[] }>(
        '/api/v1/spaces/{spaceId}/states',
        { spaceId: resolveCanonicalSpaceId(projectId) } as never,
      );
      return res.states;
    },

    getStateCounts: (projectId: string): Promise<Record<string, number>> =>
      contractGetPath('/api/v1/spaces/{spaceId}/states/counts', { spaceId: resolveCanonicalSpaceId(projectId) } as never) as Promise<Record<string, number>>,

    createState: (projectId: string, data: CreateStateInput) =>
      contractPostPath('/api/v1/spaces/{spaceId}/states', { spaceId: resolveCanonicalSpaceId(projectId) } as never, data as never) as Promise<{ state: State; states: State[] }>,

    updateState: (projectId: string, stateId: string, data: UpdateStateInput) =>
      contractPutPath('/api/v1/spaces/{spaceId}/states/{stateId}', { spaceId: resolveCanonicalSpaceId(projectId), stateId } as never, data as never) as Promise<{ state: State; states: State[] }>,

    reorderStates: (projectId: string, states: ReorderStateItem[]) =>
      contractPutPath('/api/v1/spaces/{spaceId}/states/reorder', { spaceId: resolveCanonicalSpaceId(projectId) } as never, { states } as never) as Promise<{ states: State[] }>,

    deleteState: (projectId: string, stateId: string, targetStateId?: string) =>
      contractDeletePath('/api/v1/spaces/{spaceId}/states/{stateId}', { spaceId: resolveCanonicalSpaceId(projectId), stateId } as never, undefined, { params: targetStateId ? { targetStateId } : undefined }) as Promise<{ success: boolean; deletedId: string; states: State[] }>,

    resetStates: (projectId: string) =>
      contractPostPath('/api/v1/spaces/{spaceId}/states/reset', { spaceId: resolveCanonicalSpaceId(projectId) } as never, undefined) as Promise<{ states: State[] }>,
  },

  // ── 3. Assignments & Members ──────────────────────────────────────────────
  assignments: {
    getEligibleAssignees: async (projectId: string) => {
      const res = await contractGetPath<
        '/api/v1/spaces/{spaceId}/work-items/assignees',
        { members: ProjectMember[] }
      >('/api/v1/spaces/{spaceId}/work-items/assignees', { spaceId: resolveCanonicalSpaceId(projectId) } as never);
      return res.members;
    },

    assign: (projectId: string, itemId: string, assigneeId: string | null) =>
      contractPostPath('/api/v1/spaces/{spaceId}/work-items/{workItemId}/assign', { spaceId: resolveCanonicalSpaceId(projectId), workItemId: itemId } as never, { assigneeId } as never) as Promise<AssignmentResponse>,

    unassign: (projectId: string, itemId: string) =>
      contractPostPath('/api/v1/spaces/{spaceId}/work-items/{workItemId}/unassign', { spaceId: resolveCanonicalSpaceId(projectId), workItemId: itemId } as never, undefined) as Promise<AssignmentResponse>,

    setAssignees: (projectId: string, itemId: string, assigneeIds: string[]) =>
      contractPutPath('/api/v1/spaces/{spaceId}/work-items/{workItemId}/assignees', { spaceId: resolveCanonicalSpaceId(projectId), workItemId: itemId } as never, { assigneeIds } as never) as Promise<AssigneeListResponse>,

    removeAssignee: (projectId: string, itemId: string, targetUserId: string) =>
      contractDeletePath('/api/v1/spaces/{spaceId}/work-items/{workItemId}/assignees/{targetUserId}', { spaceId: resolveCanonicalSpaceId(projectId), workItemId: itemId, targetUserId } as never) as Promise<AssigneeListResponse>,

    bulkAssign: (projectId: string, workItemIds: string[], assigneeId: string | null) =>
      contractPostPath('/api/v1/spaces/{spaceId}/work-items/bulk-assign', { spaceId: resolveCanonicalSpaceId(projectId) } as never, { workItemIds, assigneeId } as never) as Promise<{ updatedCount: number; workItemIds: string[]; assigneeId: string | null }>,
  },

  // ── 4. Relations (Dependencies) ───────────────────────────────────────────
  relations: {
    getRelations: (itemId: string) =>
      contractGetPath('/api/v1/work-items/{workItemId}/relations', { workItemId: itemId } as never) as Promise<{ relations: Relation[] }>,

    addRelation: (itemId: string, input: AddRelationInput) => {
      const target = input.targetWorkItemId || input.targetId || '';
      return contractPostPath('/api/v1/work-items/{workItemId}/relations', { workItemId: itemId } as never, {
        targetWorkItemId: target,
        type: input.type,
      } as never) as Promise<RelationResponse>;
    },

    removeRelation: (itemId: string, targetId: string) =>
      contractDeletePath('/api/v1/work-items/{workItemId}/relations/{targetWorkItemId}', { workItemId: itemId, targetWorkItemId: targetId } as never) as Promise<RelationResponse>,

    getViolations: (itemId: string) =>
      contractGetPath('/api/v1/work-items/{workItemId}/relations/violations', { workItemId: itemId } as never) as Promise<{ violations: unknown[] }>,

    getProjectCpm: (projectId: string) =>
      contractGetPath('/api/v1/spaces/{spaceId}/work-items/cpm', { spaceId: resolveCanonicalSpaceId(projectId) } as never) as Promise<ServerCpmAnalysisDto>,
  },

  // ── 5. Labels & Tags ──────────────────────────────────────────────────────
  labels: {
    getProjectLabels: async (projectId: string): Promise<Label[]> => {
      const data = await contractGetPath('/api/v1/spaces/{spaceId}/labels', { spaceId: resolveCanonicalSpaceId(projectId) } as never) as { labels: Label[] };
      return data.labels;
    },

    list: async (projectId?: string, type?: string): Promise<Label[]> => {
      if (projectId) return workItemApi.labels.getProjectLabels(projectId);
      const spaceId = resolveCanonicalSpaceId(projectId);
      if (!spaceId) throw new Error('spaceId is required to list labels');
      const normalizedType = type === 'work-item' ? 'work_item' : type;
      const data = await contractGetPath<
        '/api/v1/spaces/{spaceId}/labels',
        { labels: Label[] }
      >('/api/v1/spaces/{spaceId}/labels', { spaceId } as never, { params: { type: normalizedType } });
      return data.labels;
    },
  },

  // ── 6. Comments & Discussions ─────────────────────────────────────────────
  comments: {
    getComments: (itemId: string) =>
      contractGetPath<'/api/v1/work-items/{workItemId}/comments', { comments: ActivityLog[] }>(
        '/api/v1/work-items/{workItemId}/comments',
        { workItemId: itemId } as never,
      ),

    addComment: (itemId: string, content: string) =>
      contractPostPath('/api/v1/work-items/{workItemId}/comments', { workItemId: itemId } as never, { content } as never) as Promise<{ comment: ActivityLog }>,

    updateComment: (itemId: string, commentId: string, content: string) =>
      contractPutPath('/api/v1/work-items/comments/{commentId}', { commentId } as never, { content } as never) as Promise<{ comment: ActivityLog }>,

    reactComment: (itemId: string, commentId: string, emoji: string) =>
      contractPostPath('/api/v1/work-items/comments/{commentId}/reactions', { commentId } as never, { emoji } as never) as Promise<{ comment: ActivityLog }>,

    deleteComment: (itemId: string, commentId: string) =>
      contractDeletePath('/api/v1/work-items/comments/{commentId}', { commentId } as never),

    addReply: (commentId: string, content: string) =>
      contractPostPath('/api/v1/work-items/comments/{commentId}/replies', { commentId } as never, { content } as never) as Promise<{ comment: ActivityLog }>,
  },

  // ── 7. Attachments & Entity Links ─────────────────────────────────────────
  attachments: {
    presignAttachment: (itemId: string, data: { filename: string; mimeType?: string; size?: number }) =>
      contractPostPath('/api/v1/work-items/{workItemId}/attachments/presign', { workItemId: itemId } as never, data as never) as Promise<{ signedUrl: string; uploadUrl: string; storageKey: string; fileUrl: string; publicUrl: string }>,

    getWorkItemAttachments: (itemId: string) =>
      contractGetPath('/api/v1/work-items/{workItemId}/attachments', { workItemId: itemId } as never) as Promise<{
        workItemId?: string;
        total?: number;
        attachments?: Attachment[];
        center?: Attachments;
        pages?: AttachPageItem[];
        papers?: AttachPaperItem[];
        files?: AttachFileItem[];
        links?: AttachLinkItem[];
      }>,

    getAttachment: (attachmentId: string) =>
      contractGetPath('/api/v1/attachments/{id}', { id: attachmentId } as never) as Promise<unknown>,

    uploadFile: async (
      itemId: string,
      file: File,
      options?: { spaceId?: string },
    ) => {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('fileName', file.name);
      if (options?.spaceId) {
        formData.append('spaceId', options.spaceId);
      }
      return contractPostPath('/api/v1/work-items/{workItemId}/attachments/upload', { workItemId: itemId } as never, formData as never) as Promise<{ id?: string; file: AttachFileItem }>;
    },

    uploadAttachment: (itemId: string, formData: FormData) =>
      contractPostPath('/api/v1/work-items/{workItemId}/attachments/upload', { workItemId: itemId } as never, formData as never),

    deleteAttachment: (itemId: string, attachmentId: string) =>
      contractDeletePath('/api/v1/work-items/{workItemId}/attachments/{attachmentId}', { workItemId: itemId, attachmentId } as never),

    attachPage: (itemId: string, data: AttachPageInput) =>
      contractPostPath('/api/v1/work-items/{workItemId}/attach/pages', { workItemId: itemId } as never, data as never) as Promise<{ message: string; workItem: Item; page: AttachPageItem }>,

    detachPage: (itemId: string, pageId: string) =>
      contractDeletePath('/api/v1/work-items/{workItemId}/attach/pages/{pageId}', { workItemId: itemId, pageId } as never) as Promise<{ message: string; workItem: Item }>,

    attachPaper: (itemId: string, data: AttachPaperInput) =>
      contractPostPath('/api/v1/work-items/{workItemId}/attach/papers', { workItemId: itemId } as never, data as never) as Promise<{ message: string; workItem: Item; paper: AttachPaperItem }>,

    detachPaper: (itemId: string, paperId: string) =>
      contractDeletePath('/api/v1/work-items/{workItemId}/attach/papers/{paperId}', { workItemId: itemId, paperId } as never) as Promise<{ message: string; workItem: Item }>,

    attachFile: (itemId: string, data: AttachFileInput) =>
      contractPostPath('/api/v1/work-items/{workItemId}/attach/files', { workItemId: itemId } as never, data as never) as Promise<{ message: string; workItem: Item; file: AttachFileItem }>,

    detachFile: (itemId: string, fileId: string) =>
      contractDeletePath('/api/v1/work-items/{workItemId}/attach/files/{fileId}', { workItemId: itemId, fileId } as never) as Promise<{ message: string; workItem: Item }>,

    attachLink: (itemId: string, data: AttachLinkInput) =>
      contractPostPath('/api/v1/work-items/{workItemId}/attach/links', { workItemId: itemId } as never, data as never) as Promise<{ message: string; workItem: Item; link: AttachLinkItem }>,

    detachLink: (itemId: string, linkIndex: number) =>
      contractDeletePath('/api/v1/work-items/{workItemId}/attach/links/{linkIndex}', { workItemId: itemId, linkIndex } as never) as Promise<{ message: string; workItem: Item }>,
  },

  // ── 8. History & Activities ───────────────────────────────────────────────
  history: {
    getActivityLogs: (itemId: string) =>
      contractGetPath<'/api/v1/work-items/{workItemId}/activity', { workItemId: string; total: number; activities: ActivityLog[] }>(
        '/api/v1/work-items/{workItemId}/activity',
        { workItemId: itemId } as never,
      ),
  },

  // ── 9. Archive & Retention (Project-Scoped Archives API) ──────────────────
  archive: {
    archive: (id: string, projectId: string) =>
      contractPostPath('/api/v1/spaces/{spaceId}/work-items/archives', { spaceId: resolveCanonicalSpaceId(projectId) } as never, {
        workItemIds: [id],
      } as never) as Promise<{ success?: boolean; archivedWorkItems?: number; message: string }>,

    restore: (id: string, projectId: string) =>
      contractPostPath('/api/v1/spaces/{spaceId}/work-items/archives/restore', { spaceId: resolveCanonicalSpaceId(projectId) } as never, {
        workItemIds: [id],
      } as never) as Promise<{ success?: boolean; restoredWorkItems?: number; message: string }>,

    bulkArchive: (ids: string[], projectId: string) =>
      contractPostPath('/api/v1/spaces/{spaceId}/work-items/archives', { spaceId: resolveCanonicalSpaceId(projectId) } as never, { workItemIds: ids } as never) as Promise<{ message: string; archivedWorkItems?: number }>,

    bulkRestore: (ids: string[], projectId: string) =>
      contractPostPath('/api/v1/spaces/{spaceId}/work-items/archives/restore', { spaceId: resolveCanonicalSpaceId(projectId) } as never, { workItemIds: ids } as never) as Promise<{ message: string; restoredWorkItems?: number }>,

    getArchived: (projectId: string) =>
      contractGetPath<'/api/v1/spaces/{spaceId}/work-items/archives', ArchivedItemsResponse>(
        '/api/v1/spaces/{spaceId}/work-items/archives',
        { spaceId: resolveCanonicalSpaceId(projectId) } as never,
        { params: { type: 'work-items' } },
      ),
  },

} as const;

export { AVAILABLE_LABEL_COLORS, DEFAULT_LABEL_COLOR } from "@/features/projects/project-id/work-items/types/constants";

export default workItemApi;
