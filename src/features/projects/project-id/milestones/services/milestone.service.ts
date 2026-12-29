import { contractDeletePath, contractGetPath, contractPatchPath, contractPostPath } from '@/shared/lib/contract-api';
import type { ApiSchema } from '@/shared/lib/typed-api';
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
    return contractGetPath<'/api/v1/spaces/{spaceId}/milestones', MilestoneListResponse>(
      '/api/v1/spaces/{spaceId}/milestones',
      { spaceId: projectId },
      { params: status ? { status } : undefined },
    );
  },

  getById: (projectId: string, milestoneId: string) =>
    contractGetPath<'/api/v1/spaces/{spaceId}/milestones/{milestoneId}', MilestoneDetail>(
      '/api/v1/spaces/{spaceId}/milestones/{milestoneId}',
      { spaceId: projectId, milestoneId },
    ),

  create: (projectId: string, input: CreateMilestoneInput) =>
    contractPostPath<'/api/v1/spaces/{spaceId}/milestones', Milestone>(
      '/api/v1/spaces/{spaceId}/milestones', { spaceId: projectId },
      Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)) as ApiSchema<'CreateMilestoneDto'>,
    ),

  update: (
    projectId: string,
    milestoneId: string,
    input: UpdateMilestoneInput,
  ) =>
    contractPatchPath<'/api/v1/spaces/{spaceId}/milestones/{milestoneId}', Milestone>(
      '/api/v1/spaces/{spaceId}/milestones/{milestoneId}',
      { spaceId: projectId, milestoneId },
      Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)) as ApiSchema<'UpdateMilestoneDto'>,
    ),

  remove: (projectId: string, milestoneId: string) =>
    contractDeletePath<'/api/v1/spaces/{spaceId}/milestones/{milestoneId}', { deleted: true; id: string }>(
      '/api/v1/spaces/{spaceId}/milestones/{milestoneId}',
      { spaceId: projectId, milestoneId },
    ),

  linkWorkItems: (
    projectId: string,
    milestoneId: string,
    workItemIds: string[],
  ) =>
    contractPostPath<'/api/v1/spaces/{spaceId}/milestones/{milestoneId}/work-items', MilestoneDetail>(
      '/api/v1/spaces/{spaceId}/milestones/{milestoneId}/work-items',
      { spaceId: projectId, milestoneId }, { workItemIds },
    ),

  unlinkWorkItem: (
    projectId: string,
    milestoneId: string,
    workItemId: string,
  ) =>
    contractDeletePath<'/api/v1/spaces/{spaceId}/milestones/{milestoneId}/work-items/{workItemId}', MilestoneDetail>(
      '/api/v1/spaces/{spaceId}/milestones/{milestoneId}/work-items/{workItemId}',
      { spaceId: projectId, milestoneId, workItemId },
    ),
};
