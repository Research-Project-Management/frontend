'use client';

import dynamic from 'next/dynamic';
import { useSpaceStore, type ActiveSpace } from '@/features/shell/store/space.store';
import {
  prefetchLibraryCollection,
  prefetchLibraryProjectScope,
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
  prefetchLibraryProjectScope,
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
