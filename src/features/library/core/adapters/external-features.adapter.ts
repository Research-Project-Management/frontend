'use client';

import dynamic from 'next/dynamic';
import { useQuery } from '@tanstack/react-query';
import { contractGetPath } from '@/shared/lib/contract-api';
import { useSpaceStore, type ActiveSpace } from '@/features/shell/store/space.store';
import {
  prefetchLibraryCollection,
  prefetchLibrarySpaceScope,
} from '@/features/shell/lib/navigation-prefetch';
import { useProjects } from '@/features/projects/shell/hooks/use-project';
import {
  useIntegrations,
  useRemoteCollections,
} from '@/features/settings/hooks/use-integrations';
import { integrationService } from '@/features/settings/services/integration.service';
import { useAiCompanionStore } from '@/features/ai';

/**
 * Anti-Corruption Layer (ACL) for External Feature Dependencies.
 *
 * No layer inside `features/library` (except `core/adapters/*`) may import directly
 * from external features (`features/shell`, `features/projects`, `features/settings`,
 * `features/ai`, `features/auth`). All cross-feature dependencies are isolated here.
 */
export {
  useSpaceStore,
  type ActiveSpace,
  prefetchLibraryCollection,
  prefetchLibrarySpaceScope,
  useProjects,
  useIntegrations,
  useRemoteCollections,
  integrationService,
  useAiCompanionStore,
};

export const AiCompanionSidebar = dynamic(
  () => import('@/features/ai').then((m) => m.CompanionDrawer),
  { ssr: false, loading: () => null },
);

export interface LinkedExperimentGroup {
  id: string;
  code: string;
  name: string;
  hypothesis: string | null;
  conclusionStatus: 'open' | 'validated' | 'refuted' | 'inconclusive';
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function usePaperExperimentsQuery(spaceId?: string, paperId?: string) {
  const rawScope = spaceId || 'personal';
  const resolvedSpace = UUID_RE.test(rawScope) ? rawScope : 'personal';
  const isProjectScope = UUID_RE.test(rawScope);

  const query = useQuery({
    queryKey: ['library-paper-experiments', resolvedSpace, paperId ?? ''],
    queryFn: () =>
      contractGetPath(
        '/api/v1/spaces/{spaceId}/experiments',
        { spaceId: resolvedSpace },
        { params: { paperRefId: paperId! } },
      ) as Promise<LinkedExperimentGroup[]>,
    enabled: Boolean(paperId && UUID_RE.test(paperId)),
    staleTime: 20_000,
  });

  return {
    ...query,
    groups: query.data ?? [],
    resolvedSpace,
    isProjectScope,
  };
}
