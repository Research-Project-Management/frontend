import type { QueryClient } from '@tanstack/react-query';
import { contractGetPath } from '@/shared/lib/contract-api';
import type { BffEnvelope, BffResponseMeta } from '@/shared/types/bff.types';
import {
  projectKeys,
  type Project,
  type ProjectListResponse,
} from '@/features/projects/shell/services/project.service';
import type { ProjectOverviewData } from '@/features/projects/project-id/overview/types/overview.types';
import type { YourWorkSummaryResponse } from '@/features/projects/your-work/schemas/your-work.schema';
import { experimentKeys } from '@/features/experiments/sdk/keys';
import type { ExperimentItem } from '@/features/experiments/types/group.types';
import type {
  RunFacetsResponse,
  RunListResponse,
} from '@/features/experiments/types/run.types';
import { normalizeCanonicalSpaceId } from '@/shared/lib/space-scope';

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

export const DEFAULT_EXPERIMENTS_BOOTSTRAP_LIMIT = 100;

export function clampExperimentsBootstrapLimit(limit?: number): number {
  if (typeof limit !== 'number' || !Number.isFinite(limit)) {
    return DEFAULT_EXPERIMENTS_BOOTSTRAP_LIMIT;
  }
  return Math.min(200, Math.max(20, Math.trunc(limit)));
}

export interface WebExperimentsBootstrapData {
  spaceId: string;
  runsLimit: number;
  groups: ExperimentItem[];
  runs: RunListResponse;
  facets: RunFacetsResponse;
}

export const webBffKeys = {
  spaceShell: () => ['bff', 'web', 'space-shell'] as const,
  spaceBootstrap: (spaceId: string) =>
    ['bff', 'web', 'space-bootstrap', normalizeCanonicalSpaceId(spaceId)] as const,
  experimentsBootstrap: (
    spaceId: string,
    limit = DEFAULT_EXPERIMENTS_BOOTSTRAP_LIMIT,
  ) =>
    [
      'bff',
      'web',
      'experiments-bootstrap',
      normalizeCanonicalSpaceId(spaceId),
      clampExperimentsBootstrapLimit(limit),
    ] as const,
};

export function fetchWebSpaceShell(options?: {
  refresh?: boolean;
  signal?: AbortSignal;
}): Promise<BffEnvelope<WebSpaceShellData>> {
  return contractGetPath('/api/v1/bff/web/space-shell', {}, {
      params: options?.refresh ? { refresh: 'true' } : undefined,
      signal: options?.signal,
    },
  );
}

export function fetchWebSpaceBootstrap(
  spaceId: string,
  options?: { refresh?: boolean; signal?: AbortSignal },
): Promise<BffEnvelope<WebSpaceBootstrapData>> {
  return contractGetPath('/api/v1/bff/web/spaces/{spaceId}/bootstrap', { spaceId }, {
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
    const myProjects: Project[] = [];
    const sharedProjects: Project[] = [];

    for (const item of projects.items) {
      if (mySet.has(item.id)) myProjects.push(item);
      if (sharedSet.has(item.id)) sharedProjects.push(item);
    }

    const listResponse: ProjectListResponse = {
      projects: projects.items,
      myProjects,
      sharedProjects,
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

export function fetchWebExperimentsBootstrap(
  spaceId: string,
  options?: { limit?: number; refresh?: boolean; signal?: AbortSignal },
): Promise<BffEnvelope<WebExperimentsBootstrapData>> {
  const limit = clampExperimentsBootstrapLimit(options?.limit);
  const params: Record<string, string> = { limit: String(limit) };
  if (options?.refresh) {
    params.refresh = 'true';
  }
  return contractGetPath('/api/v1/bff/web/spaces/{spaceId}/experiments-bootstrap', { spaceId }, {
      params,
      signal: options?.signal,
    },
  );
}

export function hydrateExperimentsBootstrapCache(
  queryClient: QueryClient,
  requestedSpaceId: string,
  envelope: BffEnvelope<WebExperimentsBootstrapData>,
): void {
  const data = envelope.data;
  if (!data) return;

  const scopeIds = new Set(
    [requestedSpaceId, data.spaceId]
      .filter((id): id is string => Boolean(id))
      .map((id) => normalizeCanonicalSpaceId(id)),
  );
  const degraded = new Set(envelope.meta?.degradedSections ?? []);
  const runsLimit = clampExperimentsBootstrapLimit(data.runsLimit);

  for (const scopeId of scopeIds) {
    queryClient.setQueryData(experimentKeys.groups(scopeId, false), data.groups);
    if (!degraded.has('runs')) {
      queryClient.setQueryData(
        experimentKeys.runs(scopeId, {
          sortBy: 'createdAt',
          sortDir: 'desc',
          limit: runsLimit,
          offset: 0,
        }),
        data.runs,
      );
    }
    if (!degraded.has('facets')) {
      queryClient.setQueryData(
        experimentKeys.runFacets(scopeId, 'all'),
        data.facets,
      );
    }
  }
}

export function prefetchWebExperimentsBootstrap(
  queryClient: QueryClient,
  spaceId: string,
  limit = DEFAULT_EXPERIMENTS_BOOTSTRAP_LIMIT,
): Promise<void> {
  const runsLimit = clampExperimentsBootstrapLimit(limit);
  return queryClient.prefetchQuery({
    queryKey: webBffKeys.experimentsBootstrap(spaceId, runsLimit),
    staleTime: 15_000,
    queryFn: async ({ signal }) => {
      const envelope = await fetchWebExperimentsBootstrap(spaceId, {
        limit: runsLimit,
        signal,
      });
      hydrateExperimentsBootstrapCache(queryClient, spaceId, envelope);
      return envelope;
    },
  });
}
