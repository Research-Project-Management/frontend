'use client';

import { useQuery } from '@tanstack/react-query';
import {
  fetchWebSpaceBootstrap,
  fetchWebSpaceShell,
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
