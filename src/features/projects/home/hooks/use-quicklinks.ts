'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { toast } from 'sonner';
import { logger } from '@/shared/lib/logger';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { getQuicklinksStorageKey } from '@/config/storage-keys';
import { memoryGovernor } from '@/shared/lib/memory-governor';
import { getErrorMessage } from '@/shared/lib/utils';
import {
  fetchQuicklinksFromSettings,
  saveQuicklinksToSettings,
} from '../services/quicklinks.service';
import type { Quicklink } from '../types/home.types';

const quicklinksMemoryCache = new Map<string, Quicklink[]>();

if (typeof window !== 'undefined') {
  memoryGovernor.register({
    id: 'home-quicklinks-cache',
    domain: 'workspace',
    priority: 40,
    reclaim: ({ level }) => {
      if (level !== 'logout') return 0;
      const count = quicklinksMemoryCache.size;
      quicklinksMemoryCache.clear();
      return count;
    },
    getStats: () => ({
      id: 'home-quicklinks-cache',
      domain: 'workspace',
      entryCount: quicklinksMemoryCache.size,
    }),
  });
}

const DEFAULT_QUICKLINKS: ReadonlyArray<{ id: string; title: string; url: string }> = [
  {
    id: 'default-google-scholar',
    title: 'Google Scholar',
    url: 'https://scholar.google.com',
  },
  {
    id: 'default-ieee-xplore',
    title: 'IEEE Xplore',
    url: 'https://ieeexplore.ieee.org',
  },
  {
    id: 'default-springer-link',
    title: 'SpringerLink',
    url: 'https://link.springer.com',
  },
];

function createInitialQuicklinks(): Quicklink[] {
  const now = new Date().toISOString();
  return DEFAULT_QUICKLINKS.map((item) => ({
    ...item,
    createdAt: now,
  }));
}

function readLocalQuicklinksRaw(storageKey: string): Quicklink[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw === null) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Quicklink[]) : [];
  } catch (err) {
    logger.error('[useQuicklinks] Failed to read local quicklinks', err);
    return null;
  }
}

function writeLocalQuicklinks(storageKey: string, links: Quicklink[]): void {
  quicklinksMemoryCache.set(storageKey, links);
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(storageKey, JSON.stringify(links));
  } catch (_err) {
    /* ignore storage quota or private-mode write errors */
  }
}

export function useQuicklinks(spaceId: string = 'personal') {
  const { user } = useAuth();
  const storageKey = getQuicklinksStorageKey(user?.id, spaceId);

  const [links, setLinks] = useState<Quicklink[]>(
    () => quicklinksMemoryCache.get(storageKey) ?? [],
  );
  const [isLoaded, setIsLoaded] = useState<boolean>(
    () => quicklinksMemoryCache.has(storageKey),
  );
  const linksRef = useRef<Quicklink[]>(links);

  useEffect(() => {
    linksRef.current = links;
  }, [links]);

  useEffect(() => {
    let cancelled = false;

    const loadQuicklinks = async () => {
      const localExisting = readLocalQuicklinksRaw(storageKey);
      let resolved: Quicklink[] | null = null;

      if (user?.id) {
        try {
          const remoteLinks = await fetchQuicklinksFromSettings(spaceId);
          if (cancelled) return;
          if (Array.isArray(remoteLinks)) {
            resolved = remoteLinks;
          } else {
            const initialSeed = localExisting ?? createInitialQuicklinks();
            resolved = initialSeed;
            try {
              await saveQuicklinksToSettings(spaceId, initialSeed);
            } catch (syncErr) {
              logger.error('[useQuicklinks] Failed to seed backend quicklinks', syncErr);
            }
          }
        } catch (err) {
          logger.error('[useQuicklinks] Failed to fetch quicklinks from backend', err);
        }
      }

      if (cancelled) return;

      if (resolved === null) {
        resolved = localExisting ?? createInitialQuicklinks();
      }

      writeLocalQuicklinks(storageKey, resolved);
      linksRef.current = resolved;
      setLinks(resolved);
      setIsLoaded(true);
    };

    void loadQuicklinks();

    return () => {
      cancelled = true;
    };
  }, [spaceId, storageKey, user?.id]);

  const persistUpdate = useCallback(
    (previousLinks: Quicklink[], nextLinks: Quicklink[]) => {
      linksRef.current = nextLinks;
      setLinks(nextLinks);
      writeLocalQuicklinks(storageKey, nextLinks);

      if (!user?.id) return;

      void saveQuicklinksToSettings(spaceId, nextLinks).catch((err: unknown) => {
        logger.error('[useQuicklinks] Failed to save quicklinks', err);
        linksRef.current = previousLinks;
        setLinks(previousLinks);
        writeLocalQuicklinks(storageKey, previousLinks);
        toast.error(getErrorMessage(err) || 'Failed to save quicklink changes', {
          id: 'quicklinks-sync-error',
        });
      });
    },
    [spaceId, storageKey, user?.id],
  );

  const addQuicklink = useCallback(
    (data: { url: string; title?: string }) => {
      const prev = linksRef.current;
      const next: Quicklink[] = [
        {
          id: crypto.randomUUID(),
          url: data.url,
          title: data.title || data.url,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ];
      persistUpdate(prev, next);
    },
    [persistUpdate],
  );

  const updateQuicklink = useCallback(
    (id: string, data: { url: string; title?: string }) => {
      const prev = linksRef.current;
      const next = prev.map((link) =>
        link.id === id
          ? { ...link, url: data.url, title: data.title || link.title }
          : link,
      );
      persistUpdate(prev, next);
    },
    [persistUpdate],
  );

  const removeQuicklink = useCallback(
    (id: string) => {
      const prev = linksRef.current;
      const next = prev.filter((link) => link.id !== id);
      persistUpdate(prev, next);
    },
    [persistUpdate],
  );

  return {
    state: { links, isLoaded },
    actions: { addQuicklink, updateQuicklink, removeQuicklink },
  };
}
