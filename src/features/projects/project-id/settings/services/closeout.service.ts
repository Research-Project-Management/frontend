import { apiGet, apiPatch } from '@/shared/lib/api';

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
    apiGet<ProjectCloseoutResponse>(`/api/v1/projects/${projectId}/closeout`),
  save: (projectId: string, input: UpdateProjectCloseoutInput) =>
    apiPatch<{ closeout: ProjectCloseout }>(
      `/api/v1/projects/${projectId}/closeout`,
      input,
    ),
};
