'use client';

import { useState, useEffect, useCallback } from 'react';
import { logger } from '@/shared/lib/logger';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { getQuicklinksStorageKey } from '@/config/storage-keys';
import { memoryGovernor } from '@/shared/lib/memory-governor';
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

export function useQuicklinks(spaceId: string = 'personal') {
  const { user } = useAuth();
  const storageKey = getQuicklinksStorageKey(user?.id, spaceId);

  const [links, setLinks] = useState<Quicklink[]>(
    () => quicklinksMemoryCache.get(storageKey) ?? []
  );
  const [isLoaded, setIsLoaded] = useState<boolean>(() =>
    quicklinksMemoryCache.has(storageKey)
  );

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw !== null) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const valid = parsed as Quicklink[];
          quicklinksMemoryCache.set(storageKey, valid);
          setLinks(valid);
        } else {
          quicklinksMemoryCache.set(storageKey, []);
          setLinks([]);
        }
      } else {
        // First-time initialization only (`raw === null`). If the user deletes all links,
        // `localStorage` stores `'[]'` (non-null), so defaults are never re-seeded.
        const defaults = createInitialQuicklinks();
        quicklinksMemoryCache.set(storageKey, defaults);
        localStorage.setItem(storageKey, JSON.stringify(defaults));
        setLinks(defaults);
      }
    } catch (e) {
      logger.error('[useQuicklinks] Failed to load quicklinks', e);
    } finally {
      setIsLoaded(true);
    }
  }, [spaceId, storageKey]);

  const addQuicklink = useCallback(
    (data: { url: string; title?: string }) => {
      setLinks((prev) => {
        const next = [
          {
            id: crypto.randomUUID(),
            url: data.url,
            title: data.title || data.url,
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ];
        quicklinksMemoryCache.set(storageKey, next);
        localStorage.setItem(storageKey, JSON.stringify(next));
        return next;
      });
    },
    [storageKey]
  );

  const updateQuicklink = useCallback(
    (id: string, data: { url: string; title?: string }) => {
      setLinks((prev) => {
        const next = prev.map((link) =>
          link.id === id
            ? { ...link, url: data.url, title: data.title || link.title }
            : link
        );
        quicklinksMemoryCache.set(storageKey, next);
        localStorage.setItem(storageKey, JSON.stringify(next));
        return next;
      });
    },
    [storageKey]
  );

  const removeQuicklink = useCallback(
    (id: string) => {
      setLinks((prev) => {
        const next = prev.filter((link) => link.id !== id);
        quicklinksMemoryCache.set(storageKey, next);
        localStorage.setItem(storageKey, JSON.stringify(next));
        return next;
      });
    },
    [storageKey]
  );

  return {
    state: { links, isLoaded },
    actions: { addQuicklink, updateQuicklink, removeQuicklink },
  };
}
