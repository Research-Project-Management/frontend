import { apiGet, apiPost } from '@/shared/lib/api';

export interface ProjectStateOption {
  id: string;
  name: string;
  color?: string;
  group?: string;
}

export interface PersonalProjectScope {
  id: string;
  name: string;
  identifier: string | null;
  avatar: string | null;
  states?: ProjectStateOption[];
  memberRole: string;
  canWrite: boolean;
}

export interface PersonalWorkItem {
  id: string;
  projectId: string;
  identifier?: string | null;
  sequenceId?: number;
  title: string;
  priority: string;
  stateId: string | null;
  columnId: string | null;
  startDate?: string | null;
  dueDate: string | null;
  createdAt?: string;
  updatedAt: string;
  author?: {
    id: string;
    name: string | null;
    avatar: string | null;
  } | null;
  assignee?: {
    id: string;
    name: string | null;
    avatar: string | null;
  } | null;
  project: {
    id: string;
    name: string;
    identifier: string | null;
    avatar: string | null;
    states?: ProjectStateOption[];
  };
}

export interface PersonalMilestoneItem {
  id: string;
  projectId: string;
  name: string;
  description: string | null;
  targetDate: string | null;
  status: string;
  sequence: number;
  project: {
    id: string;
    name: string;
    identifier: string | null;
    avatar: string | null;
  };
  totalItems: number;
  completedItems: number;
  progress: number;
}

export interface PersonalWorkItemsResponse {
  workItems: PersonalWorkItem[];
  projects: PersonalProjectScope[];
}

export interface PersonalMilestonesResponse {
  milestones: PersonalMilestoneItem[];
  projects: PersonalProjectScope[];
}

export interface CreatePersonalWorkItemPayload {
  projectId: string;
  title: string;
  priority: string;
  stateId?: string;
}

export async function getPersonalWorkItems(
  projectId?: string,
): Promise<PersonalWorkItemsResponse> {
  const query = projectId ? `?projectId=${encodeURIComponent(projectId)}` : '';
  return apiGet<PersonalWorkItemsResponse>(
    `/api/v1/analytics/your-work/work-items${query}`,
  );
}

export async function getPersonalMilestones(
  projectId?: string,
): Promise<PersonalMilestonesResponse> {
  const query = projectId ? `?projectId=${encodeURIComponent(projectId)}` : '';
  return apiGet<PersonalMilestonesResponse>(
    `/api/v1/analytics/your-work/milestones${query}`,
  );
}

export async function createPersonalWorkItem(
  payload: CreatePersonalWorkItemPayload,
): Promise<unknown> {
  return apiPost(`/api/v1/spaces/${payload.projectId}/work-items`, {
    title: payload.title,
    priority: payload.priority,
    ...(payload.stateId ? { stateId: payload.stateId } : {}),
  });
}
