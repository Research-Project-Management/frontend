'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@/features/auth/hooks/use-auth';
import {
  useProjectsQuery,
  useToggleProjectFavorite,
} from '@/features/projects/shell/hooks/use-project';
import { STORAGE_KEYS } from '@/config/storage-keys';
import { APP_EVENTS, emitAppEvent, onAppEvent } from '@/config/events';
import type {
  UseFavoritesState,
  UseFavoritesActions,
  UseFavoritesReturn,
} from '../types/favorite.types';

export * from '../types/favorite.types';

export function useFavorites(): UseFavoritesReturn {
  const { user } = useAuth();
  const { projects = [] } = useProjectsQuery();
  const toggleFavoriteMutation = useToggleProjectFavorite();

  const getStorageKey = useCallback(() => {
    return `${STORAGE_KEYS.SIDEBAR_FAVORITES}:${user?.id || 'guest'}`;
  }, [user?.id]);

  const readFavorites = useCallback((): Set<string> => {
    if (typeof window === 'undefined') return new Set();
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(getStorageKey());
    } catch (_err) {
      // Ignore storage read errors in restricted environments
      return new Set();
    }
    if (!saved) return new Set();
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(saved);
    } catch (_err) {
      // Ignore malformed JSON in localStorage fallback
    }
    if (Array.isArray(parsed)) {
      return new Set<string>(parsed.filter((item): item is string => typeof item === 'string'));
    }
    return new Set();
  }, [getStorageKey]);

  const [localFavoriteIds, setLocalFavoriteIds] = useState<Set<string>>(() => new Set());

  const serverFavoriteIds = useMemo(() => {
    const ids = new Set<string>();
    for (const proj of projects) {
      if (proj.isFavorite) {
        ids.add(proj.id);
      }
    }
    return ids;
  }, [projects]);

  const favoriteIds = useMemo(() => {
    if (projects.length > 0) {
      return serverFavoriteIds;
    }
    return localFavoriteIds;
  }, [projects.length, serverFavoriteIds, localFavoriteIds]);

  useEffect(() => {
    setLocalFavoriteIds(readFavorites());

    const handleSync = () => {
      setLocalFavoriteIds(readFavorites());
    };

    window.addEventListener('storage', handleSync);
    const offFavorites = onAppEvent(APP_EVENTS.FAVORITES_CHANGED, handleSync);

    return () => {
      window.removeEventListener('storage', handleSync);
      offFavorites();
    };
  }, [readFavorites]);

  const saveFavorites = useCallback(
    (next: Set<string>) => {
      if (typeof window === 'undefined') return;
      const serialized = JSON.stringify(Array.from(next));
      try {
        localStorage.setItem(getStorageKey(), serialized);
      } catch (_err) {
        // Ignore storage write errors in restricted environments
      }
      emitAppEvent(APP_EVENTS.FAVORITES_CHANGED);
    },
    [getStorageKey]
  );

  const toggleFavorite = useCallback(
    (id: string, e?: React.MouseEvent) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }

      const previous = new Set(favoriteIds);
      const willBeFavorite = !previous.has(id);
      const next = new Set(previous);
      if (willBeFavorite) {
        next.add(id);
      } else {
        next.delete(id);
      }

      setLocalFavoriteIds(next);
      saveFavorites(next);

      // Synchronize with server API and roll back on failure
      if (id) {
        toggleFavoriteMutation.mutate(
          { projectId: id, isFavorite: willBeFavorite },
          {
            onError: () => {
              setLocalFavoriteIds(previous);
              saveFavorites(previous);
            },
          }
        );
      }
    },
    [favoriteIds, saveFavorites, toggleFavoriteMutation]
  );

  const addFavorite = useCallback(
    (id: string) => {
      if (!favoriteIds.has(id)) {
        toggleFavorite(id);
      }
    },
    [favoriteIds, toggleFavorite]
  );

  const removeFavorite = useCallback(
    (id: string) => {
      if (favoriteIds.has(id)) {
        toggleFavorite(id);
      }
    },
    [favoriteIds, toggleFavorite]
  );

  const clearFavorites = useCallback(() => {
    const previousIds = Array.from(favoriteIds);
    const empty = new Set<string>();
    setLocalFavoriteIds(empty);
    saveFavorites(empty);
    for (const id of previousIds) {
      toggleFavoriteMutation.mutate({ projectId: id, isFavorite: false });
    }
  }, [favoriteIds, saveFavorites, toggleFavoriteMutation]);

  const isFavorite = useCallback(
    (id: string) => favoriteIds.has(id),
    [favoriteIds]
  );

  const state: UseFavoritesState = useMemo(
    () => ({
      favoriteIds,
      isPending: toggleFavoriteMutation.isPending,
      count: favoriteIds.size,
    }),
    [favoriteIds, toggleFavoriteMutation.isPending]
  );

  const actions: UseFavoritesActions = useMemo(
    () => ({
      toggleFavorite,
      isFavorite,
      addFavorite,
      removeFavorite,
      clearFavorites,
    }),
    [toggleFavorite, isFavorite, addFavorite, removeFavorite, clearFavorites]
  );

  return {
    state,
    actions,
    favoriteIds,
    toggleFavorite,
    isFavorite,
    isPending: toggleFavoriteMutation.isPending,
  };
}
