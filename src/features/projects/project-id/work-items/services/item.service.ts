/**
 * Unified WorkItem API Client
 * Consolidated gateway for all Work Item network operations.
 * Replaces 12 fragmented shallow service files with a single cohesive, strongly-typed API.
 */

import { apiGet, apiPost, apiPut, apiDelete } from '@/shared/lib/api';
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

export interface ArchivedItemsResponse {
  archivedItems?: Item[];
  workItems?: Item[];
  count: number;
  total?: number;
}

export interface ProjectAnalyticsDistribution {
  totalItems?: number;
  completedItems?: number;
  completionRate?: number;
  state: Record<string, number>;
  priority: Record<string, number>;
  assignee: Array<{
    userId: string;
    name: string;
    avatar: string | null;
    count: number;
  }>;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

const normalizeWorkItemEntity = (raw: Item): Item => {
  if (!raw || typeof raw !== 'object') return raw;
  const item = raw as Item & {
    parentWorkItemId?: string | null;
    parentId?: string | null;
    childWorkItems?: Item[];
    subItems?: Item[];
    content?: string;
    description?: string;
    stateId?: string;
    createdById?: string;
    createdBy?: { id?: string } | null;
  };
  const parentId = item.parentId ?? item.parentWorkItemId ?? null;
  const childWorkItems = item.childWorkItems || item.subItems || [];
  const description = item.description ?? item.content ?? '';
  const assigneeIds = Array.isArray(item.assigneeIds)
    ? item.assigneeIds
    : item.assigneeId
      ? [item.assigneeId]
      : [];
  const assigneeId = item.assigneeId ?? assigneeIds[0] ?? null;
  const resolvedStateId =
    item.stateId ||
    item.columnId ||
    (item.state && typeof item.state === 'object' ? item.state.id : undefined) ||
    '';
  const resolvedAuthorId =
    item.authorId ||
    item.createdById ||
    (item.author && typeof item.author === 'object' ? item.author.id : undefined) ||
    (item.createdBy && typeof item.createdBy === 'object' ? item.createdBy.id : undefined) ||
    '';
  return {
    ...item,
    columnId: resolvedStateId,
    stateId: resolvedStateId,
    authorId: resolvedAuthorId,
    createdById: resolvedAuthorId,
    parentId,
    parentWorkItemId: parentId,
    childWorkItems,
    subItems: childWorkItems,
    description,
    content: item.content ?? description,
    assigneeId,
    assigneeIds,
  };
};

const unwrapItem = (res: unknown): { workItem: Item; item: Item } => {
  if (!res || typeof res !== 'object') {
    return { workItem: {} as Item, item: {} as Item };
  }
  const obj = res as Record<string, unknown>;
  const rawItem = (obj.workItem || obj.item || obj.data || obj) as Item;
  const item = normalizeWorkItemEntity(rawItem);
  return { workItem: item, item };
};

// ── Unified API Client ──────────────────────────────────────────────────────

export const workItemApi = {
  // ── 1. Items (Core CRUD, Ranking, Hierarchy) ──────────────────────────────
  items: {
    getProjectItems: async (
      projectId: string,
      params?: Record<string, string | string[] | number | boolean | undefined>,
    ): Promise<ProjectItemsData> => {
      const searchParams = new URLSearchParams();
      if (params) {
        for (const [key, val] of Object.entries(params)) {
          if (val === undefined || val === null || val === '') continue;
          if (Array.isArray(val)) {
            if (val.length > 0) {
              searchParams.set(key, val.join(','));
            }
          } else {
            searchParams.set(key, String(val));
          }
        }
      }
      const queryStr = searchParams.toString() ? `?${searchParams.toString()}` : '';
      const res = await apiGet<ProjectItemsData | Item[]>(`/api/v1/spaces/${projectId}/work-items${queryStr}`);
      if (Array.isArray(res)) {
        const normalized = res.map(normalizeWorkItemEntity);
        return {
          items: normalized,
          workItems: normalized,
          columns: [],
        };
      }
      const rawItems = res?.items || res?.workItems || [];
      const items = rawItems.map(normalizeWorkItemEntity);
      return {
        ...res,
        items,
        workItems: items,
        columns: res?.columns || res?.states || [],
      };
    },

    getItems: async (): Promise<Item[]> => {
      const response = await apiGet<{ data?: Item[]; workItems?: Item[] } | Item[]>(
        `/api/v1/work-items`,
      );
      if (Array.isArray(response)) return response;
      return response?.data || response?.workItems || [];
    },

    getById: async (id: string): Promise<{ workItem: Item; item: Item }> =>
      unwrapItem(await apiGet<{ workItem: Item; item?: Item }>(`/api/v1/work-items/${id}`)),

    create: async ({ projectId, ...data }: CreateItemInput & { projectId: string }): Promise<{ workItem: Item; item: Item }> =>
      unwrapItem(await apiPost<{ workItem: Item; item?: Item }>(`/api/v1/spaces/${projectId}/work-items`, data)),

    update: async ({
      id,
      workItemId,
      projectId,
      ...data
    }: { id?: string; workItemId?: string; projectId?: string } & UpdateItemInput): Promise<{ workItem: Item; item: Item }> => {
      const targetId = id || workItemId || '';
      const query = projectId ? `?projectId=${encodeURIComponent(projectId)}` : '';
      return unwrapItem(await apiPut<{ workItem: Item; item?: Item }>(`/api/v1/work-items/${targetId}${query}`, data));
    },

    delete: (id: string) =>
      apiDelete(`/api/v1/work-items/${id}`),

    duplicate: async ({
      id,
      workItemId,
      itemId,
      projectId,
    }: { id?: string; workItemId?: string; itemId?: string; projectId: string }): Promise<{ workItem: Item; item: Item }> => {
      const targetId = id || workItemId || itemId || '';
      return unwrapItem(
        await apiPost<{ workItem: Item; item?: Item; message?: string }>(`/api/v1/work-items/${targetId}/duplicate`, { projectId }),
      );
    },

    createChild: async (id: string, data: CreateSubItemInput): Promise<{ workItem: Item; item: Item }> =>
      unwrapItem(await apiPost<{ workItem: Item; item?: Item }>(`/api/v1/work-items/${id}/children`, data)),

    convertToRoot: async (id: string): Promise<{ workItem: Item; item: Item }> =>
      unwrapItem(await apiPost<{ workItem: Item; item?: Item; message?: string }>(`/api/v1/work-items/${id}/convert-to-root`)),

    reorder: ({
      projectId,
      id,
      workItemId,
      columnId,
      rank,
    }: ReorderItemInput) => {
      const targetId = id || workItemId || '';
      const payload = { workItemId: targetId, columnId, rank };
      return projectId
        ? apiPut<{ message: string }>(`/api/v1/spaces/${projectId}/work-items/reorder`, payload)
        : apiPut<{ message: string }>(`/api/v1/work-items/${targetId}/reorder`, payload);
    },

    bulkUpdate: ({
      ids,
      itemIds,
      workItemIds,
      data,
      projectId,
    }: BulkUpdateItemInput) => {
      const targetIds = ids || itemIds || workItemIds || [];
      const payload = { workItemIds: targetIds, data, projectId };
      return projectId
        ? apiPut<{ message: string; count: number }>(`/api/v1/spaces/${projectId}/work-items/bulk`, payload)
        : apiPut<{ message: string; count: number }>(`/api/v1/work-items/bulk`, payload);
    },

    bulkDelete: ({
      ids,
      itemIds,
      workItemIds,
      projectId,
    }: { ids?: string[]; itemIds?: string[]; workItemIds?: string[]; projectId?: string }) => {
      const targetIds = ids || itemIds || workItemIds || [];
      const payload = { workItemIds: targetIds, ...(projectId && { projectId }) };
      return projectId
        ? apiPost(`/api/v1/spaces/${projectId}/work-items/bulk-delete`, payload)
        : apiPost(`/api/v1/work-items/bulk-delete`, payload);
    },
  },

  // ── 2. Workflow States (Kanban Columns) ────────────────────────────────────
  states: {
    getStates: async (projectId: string): Promise<State[]> => {
      const res = await apiGet<State[] | { states?: State[]; columns?: State[] }>(`/api/v1/spaces/${projectId}/states`);
      if (Array.isArray(res)) return res as State[];
      return res?.states || res?.columns || [];
    },

    getStateCounts: (projectId: string): Promise<Record<string, number>> =>
      apiGet<Record<string, number>>(`/api/v1/spaces/${projectId}/states/counts`),

    createState: (projectId: string, data: CreateStateInput) =>
      apiPost<{ state: State; states: State[]; columns: State[] }>(
        `/api/v1/spaces/${projectId}/states`,
        data,
      ),

    updateState: (projectId: string, stateId: string, data: UpdateStateInput) =>
      apiPut<{ state: State; states: State[]; columns: State[] }>(
        `/api/v1/spaces/${projectId}/states/${stateId}`,
        data,
      ),

    reorderStates: (projectId: string, states: ReorderStateItem[]) =>
      apiPut<{ states: State[]; columns: State[] }>(
        `/api/v1/spaces/${projectId}/states/reorder`,
        { states },
      ),

    deleteState: (projectId: string, stateId: string, fallbackStateId?: string) =>
      apiDelete<{ success: boolean; states: State[]; columns: State[]; migratedTo?: string }>(
        `/api/v1/spaces/${projectId}/states/${stateId}${
          fallbackStateId ? `?targetStateId=${fallbackStateId}` : ''
        }`,
      ),

    resetStates: (projectId: string) =>
      apiPost<{ states: State[]; columns: State[] }>(
        `/api/v1/spaces/${projectId}/states/reset`,
        {},
      ),
  },

  // ── 3. Assignments & Members ──────────────────────────────────────────────
  assignments: {
    getEligibleAssignees: async (projectId: string) => {
      const res = await apiGet<
        ProjectMember[] | { members?: ProjectMember[]; data?: ProjectMember[] }
      >(`/api/v1/spaces/${projectId}/work-items/assignees`);
      if (Array.isArray(res)) return res;
      return res?.members ?? res?.data ?? [];
    },

    assign: (projectId: string, itemId: string, assigneeId: string | null) =>
      apiPost<{ message: string; workItem: Item; item?: Item }>(`/api/v1/spaces/${projectId}/work-items/${itemId}/assign`, {
        assigneeId,
      }),

    unassign: (projectId: string, itemId: string) =>
      apiPost<{ message: string; workItem: Item; item?: Item }>(`/api/v1/spaces/${projectId}/work-items/${itemId}/unassign`),

    setAssignees: (projectId: string, itemId: string, assigneeIds: string[]) =>
      apiPut<{ message: string; workItem: Item; item?: Item }>(`/api/v1/spaces/${projectId}/work-items/${itemId}/assignees`, {
        assigneeIds,
      }),

    removeAssignee: (projectId: string, itemId: string, targetUserId: string) =>
      apiDelete<{ message: string; workItem: Item; item?: Item }>(
        `/api/v1/spaces/${projectId}/work-items/${itemId}/assignees/${targetUserId}`,
      ),

    bulkAssign: (projectId: string, workItemIds: string[], assigneeId: string | null) =>
      apiPost<{ message: string; updatedCount: number }>(`/api/v1/spaces/${projectId}/work-items/bulk-assign`, {
        workItemIds,
        assigneeId,
      }),
  },

  // ── 4. Relations (Dependencies) ───────────────────────────────────────────
  relations: {
    getRelations: (itemId: string) =>
      apiGet<{ relations: Relation[] }>(`/api/v1/work-items/${itemId}/relations`),

    addRelation: (itemId: string, input: AddRelationInput) => {
      const target = input.targetWorkItemId || input.targetId || '';
      return apiPost<RelationResponse>(`/api/v1/work-items/${itemId}/relations`, {
        targetWorkItemId: target,
        type: input.type,
      });
    },

    removeRelation: (itemId: string, targetId: string) =>
      apiDelete<RelationResponse>(`/api/v1/work-items/${itemId}/relations/${targetId}`),

    getViolations: (itemId: string) =>
      apiGet<unknown[]>(`/api/v1/work-items/${itemId}/relations/violations`),

    getProjectCpm: (projectId: string) =>
      apiGet<ServerCpmAnalysisDto>(`/api/v1/spaces/${projectId}/work-items/cpm`),
  },

  // ── 5. Labels & Tags ──────────────────────────────────────────────────────
  labels: {
    getProjectLabels: async (projectId: string): Promise<Label[]> => {
      const data = await apiGet<{ labels?: Label[] }>(`/api/v1/spaces/${projectId}/labels`);
      return data.labels ?? [];
    },

    list: async (projectId?: string, type?: string): Promise<Label[]> => {
      if (projectId && projectId !== 'me') {
        return workItemApi.labels.getProjectLabels(projectId);
      }
      const params = new URLSearchParams();
      const normalizedType = type === 'work-item' ? 'work_item' : type;
      if (normalizedType) params.append('type', normalizedType);

      const queryStr = params.toString() ? `?${params.toString()}` : '';
      const data = await apiGet<Label[] | { labels?: Label[]; data?: Label[] }>(`/api/labels${queryStr}`);
      if (Array.isArray(data)) return data;
      if (Array.isArray(data?.labels)) return data.labels;
      if (Array.isArray(data?.data)) return data.data;
      return [];
    },
  },

  // ── 6. Comments & Discussions ─────────────────────────────────────────────
  comments: {
    getComments: (itemId: string) =>
      apiGet<ActivityLog[] | { comments?: ActivityLog[]; data?: ActivityLog[] }>(`/api/v1/work-items/${itemId}/comments`),

    addComment: (itemId: string, content: string) =>
      apiPost<ActivityLog>(`/api/v1/work-items/${itemId}/comments`, { content }),

    updateComment: (itemId: string, commentId: string, content: string) =>
      apiPut<{ comment: ActivityLog }>(`/api/v1/work-items/comments/${commentId}`, { content }),

    reactComment: (itemId: string, commentId: string, emoji: string) =>
      apiPost<{ comment: ActivityLog }>(`/api/v1/work-items/comments/${commentId}/reactions`, { emoji }),

    deleteComment: (itemId: string, commentId: string) =>
      apiDelete(`/api/v1/work-items/comments/${commentId}`),

    addReply: (commentId: string, content: string) =>
      apiPost<{ message: string; reply: unknown }>(`/api/v1/work-items/comments/${commentId}/replies`, { content }),
  },

  // ── 7. Attachments & Entity Links ─────────────────────────────────────────
  attachments: {
    presignAttachment: (itemId: string, data: { filename: string; mimeType?: string; size?: number }) =>
      apiPost<{ uploadUrl: string; storageKey: string; publicUrl: string }>(
        `/api/v1/work-items/${itemId}/attachments/presign`,
        data,
      ),

    getWorkItemAttachments: (itemId: string) =>
      apiGet<{
        workItemId?: string;
        total?: number;
        attachments?: Attachment[];
        center?: Attachments;
        pages?: AttachPageItem[];
        papers?: AttachPaperItem[];
        files?: AttachFileItem[];
        links?: AttachLinkItem[];
      }>(`/api/v1/work-items/${itemId}/attachments`),

    getAttachment: (attachmentId: string) =>
      apiGet<unknown>(`/api/attachments/${attachmentId}`),

    uploadFile: async (
      itemId: string,
      file: File,
      options?: { projectId?: string },
    ) => {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('fileName', file.name);
      if (options?.projectId) {
        formData.append('projectId', options.projectId);
      }
      return apiPost<{ file: AttachFileItem; workItem?: Item }>(
        `/api/v1/work-items/${itemId}/attachments/upload`,
        formData,
      );
    },

    uploadAttachment: (itemId: string, formData: FormData) =>
      apiPost(`/api/v1/work-items/${itemId}/attachments/upload`, formData),

    deleteAttachment: (itemId: string, attachmentId: string) =>
      apiDelete(`/api/v1/work-items/${itemId}/attachments/${attachmentId}`),

    attachPage: (itemId: string, data: AttachPageInput) =>
      apiPost<{ message: string; workItem: Item; item?: Item; page: AttachPageItem }>(
        `/api/v1/work-items/${itemId}/attach/pages`,
        data,
      ),

    detachPage: (itemId: string, pageId: string) =>
      apiDelete<{ message: string; workItem: Item; item?: Item }>(
        `/api/v1/work-items/${itemId}/attach/pages/${pageId}`,
      ),

    attachPaper: (itemId: string, data: AttachPaperInput) =>
      apiPost<{ message: string; workItem: Item; item?: Item; paper: AttachPaperItem }>(
        `/api/v1/work-items/${itemId}/attach/papers`,
        data,
      ),

    detachPaper: (itemId: string, paperId: string) =>
      apiDelete<{ message: string; workItem: Item; item?: Item }>(
        `/api/v1/work-items/${itemId}/attach/papers/${paperId}`,
      ),

    attachFile: (itemId: string, data: AttachFileInput) =>
      apiPost<{ message: string; workItem: Item; item?: Item; file: AttachFileItem }>(
        `/api/v1/work-items/${itemId}/attach/files`,
        data,
      ),

    detachFile: (itemId: string, fileId: string) =>
      apiDelete<{ message: string; workItem: Item; item?: Item }>(
        `/api/v1/work-items/${itemId}/attach/files/${fileId}`,
      ),

    attachLink: (itemId: string, data: AttachLinkInput) =>
      apiPost<{ message: string; workItem: Item; item?: Item; link: AttachLinkItem }>(
        `/api/v1/work-items/${itemId}/attach/links`,
        data,
      ),

    detachLink: (itemId: string, linkIndex: number) =>
      apiDelete<{ message: string; workItem: Item; item?: Item }>(
        `/api/v1/work-items/${itemId}/attach/links/${linkIndex}`,
      ),
  },

  // ── 8. History & Activities ───────────────────────────────────────────────
  history: {
    getActivityLogs: (itemId: string) =>
      apiGet<ActivityLog[] | { activities?: ActivityLog[]; data?: ActivityLog[] }>(
        `/api/v1/work-items/${itemId}/activity`,
      ),
  },

  // ── 9. Archive & Retention (Project-Scoped Archives API) ──────────────────
  archive: {
    archive: (id: string, projectId: string) =>
      apiPost<{
        success?: boolean;
        archivedWorkItems?: number;
        message: string;
      }>(`/api/v1/projects/${projectId}/archives/work-items`, {
        workItemIds: [id],
      }),

    restore: (id: string, projectId: string) =>
      apiPost<{
        success?: boolean;
        restoredWorkItems?: number;
        message: string;
      }>(`/api/v1/projects/${projectId}/archives/restore`, {
        workItemIds: [id],
      }),

    bulkArchive: (ids: string[], projectId: string) =>
      apiPost<{ message: string; archivedWorkItems?: number }>(
        `/api/v1/projects/${projectId}/archives/work-items`,
        { workItemIds: ids },
      ),

    bulkRestore: (ids: string[], projectId: string) =>
      apiPost<{ message: string; restoredWorkItems?: number }>(
        `/api/v1/projects/${projectId}/archives/restore`,
        { workItemIds: ids },
      ),

    getArchived: (projectId: string) =>
      apiGet<ArchivedItemsResponse | Item[]>(
        `/api/v1/projects/${projectId}/archives?type=work-items`,
      ),
  },

  // ── 10. Analytics ─────────────────────────────────────────────────────────
  analytics: {
    getProjectAnalytics: (projectId: string) =>
      apiGet<ProjectAnalyticsDistribution>(`/api/v1/spaces/${projectId}/analytics`),
  },
} as const;

export { AVAILABLE_LABEL_COLORS, DEFAULT_LABEL_COLOR } from "@/features/projects/project-id/work-items/types/constants";

export default workItemApi;
