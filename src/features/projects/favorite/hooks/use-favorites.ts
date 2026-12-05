'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useToggleProjectFavorite } from '@/features/projects/shell/hooks/use-project';
import { STORAGE_KEYS } from '@/config/storage-keys';
import { APP_EVENTS, emitAppEvent, onAppEvent } from '@/config/events';
import type {
  UseFavoritesState,
  UseFavoritesActions,
  UseFavoritesReturn,
} from '../types/favorite.types';

export * from '../types/favorite.types';

export function useFavorites(): UseFavoritesReturn {
  const toggleFavoriteMutation = useToggleProjectFavorite();

  const getStorageKey = useCallback(() => {
    return STORAGE_KEYS.SIDEBAR_FAVORITES;
  }, []);

  const readFavorites = useCallback((): Set<string> => {
    if (typeof window === 'undefined') return new Set();
    try {
      const key = getStorageKey();
      const saved = localStorage.getItem(key);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return new Set<string>(parsed.filter((item): item is string => typeof item === 'string'));
        }
      }
    } catch {
      // Fallback
    }
    return new Set();
  }, [getStorageKey]);

  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    setFavoriteIds(readFavorites());

    const handleSync = () => {
      setFavoriteIds(readFavorites());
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
      try {
        const serialized = JSON.stringify(Array.from(next));
        localStorage.setItem(STORAGE_KEYS.SIDEBAR_FAVORITES, serialized);
        emitAppEvent(APP_EVENTS.FAVORITES_CHANGED);
      } catch {
        // Handle storage error
      }
    },
    []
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

      setFavoriteIds(next);
      saveFavorites(next);

      // Synchronize with server API and roll back on failure
      if (id) {
        toggleFavoriteMutation.mutate(
          { projectId: id, isFavorite: willBeFavorite },
          {
            onError: () => {
              setFavoriteIds(previous);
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
    const empty = new Set<string>();
    setFavoriteIds(empty);
    saveFavorites(empty);
  }, [saveFavorites]);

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
