export const PROJECT_ARCHIVE_TABS = [
  { key: 'work-items', label: 'Work items' },
] as const;

export type ProjectArchiveTab = (typeof PROJECT_ARCHIVE_TABS)[number]['key'];

export interface ArchivedWorkItem {
  id: string;
  identifier: string | null;
  title: string;
  priority: string | null;
  stateId: string | null;
  stateGroup: string | null;
  completed: boolean;
  archivedAt: string | null;
  updatedAt: string;
  spaceId: string;
  assignee: {
    id: string;
    email: string | null;
    name: string | null;
    avatar: string | null;
  } | null;
}

export interface ArchiveCursorMeta {
  nextCursor: string | null;
  hasMore: boolean;
}

export interface ProjectScopedArchivesResponse {
  projectId: string;
  workItems: ArchivedWorkItem[];
  counts: {
    workItems: number;
    total: number;
  };
  pagination?: {
    workItems: ArchiveCursorMeta;
  };
}
