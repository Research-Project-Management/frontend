import { contractGetPath, contractPatchPath } from '@/shared/lib/contract-api';

export interface ProjectCloseout {
  id: string;
  projectId: string;
  summary: string;
  outcomes: string;
  deliverables: string[];
  closedAt: string | null;
  closedById: string | null;
  reopenedAt: string | null;
}

export interface ProjectCloseoutResponse {
  closeout: ProjectCloseout | null;
  projectState: { id: string; name: string; group: string } | null;
}

export interface UpdateProjectCloseoutInput {
  summary: string;
  outcomes: string;
  deliverables: string[];
  complete?: boolean;
}

export const CloseoutService = {
  get: (projectId: string) =>
    contractGetPath<'/api/v1/spaces/{spaceId}/project/closeout', ProjectCloseoutResponse>(
      '/api/v1/spaces/{spaceId}/project/closeout',
      { spaceId: projectId },
    ),
  save: (projectId: string, input: UpdateProjectCloseoutInput) =>
    contractPatchPath<'/api/v1/spaces/{spaceId}/project/closeout', { closeout: ProjectCloseout }>(
      '/api/v1/spaces/{spaceId}/project/closeout',
      { spaceId: projectId },
      { ...input, complete: input.complete ?? false },
    ),
};
