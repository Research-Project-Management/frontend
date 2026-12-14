import type { QueryClient } from '@tanstack/react-query';
import { apiGet } from '@/shared/lib/api';
import type { BffEnvelope, BffResponseMeta } from '@/shared/types/bff.types';
import {
  projectKeys,
  type Project,
  type ProjectListResponse,
} from '@/features/projects/shell/services/project.service';
import type { ProjectOverviewData } from '@/features/projects/project-id/overview/types/overview.types';
import type { YourWorkSummaryResponse } from '@/features/projects/your-work/schemas/your-work.schema';

export type { BffEnvelope, BffResponseMeta };

export interface WebSpaceShellData {
  projects: {
    items: Project[];
    myProjectIds: string[];
    sharedProjectIds: string[];
    total: number;
  };
  yourWork: YourWorkSummaryResponse | null;
  chat: {
    totalConversations: number;
    totalUnreadCount: number;
  };
}

export interface WebProjectChannelSummary {
  id: string;
  name: string | null;
  topic: string | null;
  isDefault: boolean;
  memberCount: number;
  unreadCount: number;
  isMuted: boolean;
  isPinned: boolean;
  updatedAt: string;
}

export interface WebSpaceBootstrapData {
  overview: ProjectOverviewData;
  channels: WebProjectChannelSummary[];
}

export const webBffKeys = {
  spaceShell: () => ['bff', 'web', 'space-shell'] as const,
  spaceBootstrap: (spaceId: string) =>
    ['bff', 'web', 'space-bootstrap', spaceId] as const,
};

export function fetchWebSpaceShell(options?: {
  refresh?: boolean;
  signal?: AbortSignal;
}): Promise<BffEnvelope<WebSpaceShellData>> {
  return apiGet<BffEnvelope<WebSpaceShellData>>(
    '/api/v1/bff/web/space-shell',
    {
      params: options?.refresh ? { refresh: 'true' } : undefined,
      signal: options?.signal,
    },
  );
}

export function fetchWebSpaceBootstrap(
  spaceId: string,
  options?: { refresh?: boolean; signal?: AbortSignal },
): Promise<BffEnvelope<WebSpaceBootstrapData>> {
  return apiGet<BffEnvelope<WebSpaceBootstrapData>>(
    `/api/v1/bff/web/spaces/${encodeURIComponent(spaceId)}/bootstrap`,
    {
      params: options?.refresh ? { refresh: 'true' } : undefined,
      signal: options?.signal,
    },
  );
}

export function hydrateSpaceShellCache(
  queryClient: QueryClient,
  envelope: BffEnvelope<WebSpaceShellData>,
): void {
  const { projects, yourWork } = envelope.data;

  if (projects && Array.isArray(projects.items)) {
    const mySet = new Set(projects.myProjectIds);
    const sharedSet = new Set(projects.sharedProjectIds);

    const listResponse: ProjectListResponse = {
      projects: projects.items,
      myProjects: projects.items.filter((p) => mySet.has(p.id)),
      sharedProjects: projects.items.filter((p) => sharedSet.has(p.id)),
      total: projects.total,
    };

    queryClient.setQueryData(projectKeys.all(), listResponse);
  }

  if (yourWork !== null) {
    queryClient.setQueryData(['your-work', 'me'], yourWork);
  }
}

export function hydrateSpaceBootstrapCache(
  queryClient: QueryClient,
  spaceId: string,
  envelope: BffEnvelope<WebSpaceBootstrapData>,
): void {
  if (envelope.data?.overview) {
    queryClient.setQueryData(
      projectKeys.overview(spaceId),
      envelope.data.overview,
    );
  }
}
