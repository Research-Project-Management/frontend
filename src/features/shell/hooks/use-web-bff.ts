'use client';

import { useQuery } from '@tanstack/react-query';
import {
  clampExperimentsBootstrapLimit,
  DEFAULT_EXPERIMENTS_BOOTSTRAP_LIMIT,
  fetchWebExperimentsBootstrap,
  fetchWebSpaceBootstrap,
  fetchWebSpaceShell,
  hydrateExperimentsBootstrapCache,
  hydrateSpaceBootstrapCache,
  hydrateSpaceShellCache,
  webBffKeys,
} from '../services/web-bff.client';

/**
 * Hydrates the Web space shell (projects, your-work, chat unread summary)
 * in a single BFF request and populates downstream TanStack Query caches.
 */
export function useWebSpaceShell(enabled = true) {
  return useQuery({
    queryKey: webBffKeys.spaceShell(),
    enabled,
    staleTime: 20_000,
    queryFn: async ({ signal, client }) => {
      const envelope = await fetchWebSpaceShell({ signal });
      hydrateSpaceShellCache(client, envelope);
      return envelope;
    },
  });
}

/**
 * Hydrates a Web Space screen (overview + shaped chat channels) in a single
 * BFF request and populates the space overview cache.
 */
export function useWebSpaceBootstrap(spaceId?: string) {
  return useQuery({
    queryKey: webBffKeys.spaceBootstrap(spaceId || ''),
    enabled: Boolean(spaceId),
    staleTime: 15_000,
    queryFn: async ({ signal, client }) => {
      const envelope = await fetchWebSpaceBootstrap(spaceId!, { signal });
      hydrateSpaceBootstrapCache(client, spaceId!, envelope);
      return envelope;
    },
  });
}

/**
 * Hydrates Web Experiments (groups + default runs catalog page + facets) in 1 RTT
 * and seeds downstream TanStack Query caches before section queries fire.
 */
export function useWebExperimentsBootstrap(
  spaceId?: string | null,
  options?: { limit?: number; enabled?: boolean },
) {
  const runsLimit = clampExperimentsBootstrapLimit(
    options?.limit ?? DEFAULT_EXPERIMENTS_BOOTSTRAP_LIMIT,
  );
  const enabled = Boolean(spaceId) && (options?.enabled ?? true);

  return useQuery({
    queryKey: webBffKeys.experimentsBootstrap(spaceId || '', runsLimit),
    enabled,
    staleTime: 15_000,
    queryFn: async ({ signal, client }) => {
      const envelope = await fetchWebExperimentsBootstrap(spaceId!, {
        limit: runsLimit,
        signal,
      });
      hydrateExperimentsBootstrapCache(client, spaceId!, envelope);
      return envelope;
    },
  });
}
