import { apiDelete, apiGet, apiPatch, apiPost } from '@/shared/lib/api';
import type {
  CreateMilestoneInput,
  Milestone,
  MilestoneDetail,
  MilestoneListResponse,
  MilestoneStatus,
  UpdateMilestoneInput,
} from '../types/milestone.types';

export const MilestoneService = {
  list: (projectId: string, status?: MilestoneStatus) => {
    const query = status ? `?status=${encodeURIComponent(status)}` : '';
    return apiGet<MilestoneListResponse>(
      `/api/v1/spaces/${projectId}/milestones${query}`,
    );
  },

  getById: (projectId: string, milestoneId: string) =>
    apiGet<MilestoneDetail>(
      `/api/v1/spaces/${projectId}/milestones/${milestoneId}`,
    ),

  create: (projectId: string, input: CreateMilestoneInput) =>
    apiPost<Milestone>(`/api/v1/spaces/${projectId}/milestones`, input),

  update: (
    projectId: string,
    milestoneId: string,
    input: UpdateMilestoneInput,
  ) =>
    apiPatch<Milestone>(
      `/api/v1/spaces/${projectId}/milestones/${milestoneId}`,
      input,
    ),

  remove: (projectId: string, milestoneId: string) =>
    apiDelete<{ deleted: true; id: string }>(
      `/api/v1/spaces/${projectId}/milestones/${milestoneId}`,
    ),

  linkWorkItems: (
    projectId: string,
    milestoneId: string,
    workItemIds: string[],
  ) =>
    apiPost<MilestoneDetail>(
      `/api/v1/spaces/${projectId}/milestones/${milestoneId}/work-items`,
      { workItemIds },
    ),

  unlinkWorkItem: (
    projectId: string,
    milestoneId: string,
    workItemId: string,
  ) =>
    apiDelete<MilestoneDetail>(
      `/api/v1/spaces/${projectId}/milestones/${milestoneId}/work-items/${workItemId}`,
    ),
};
