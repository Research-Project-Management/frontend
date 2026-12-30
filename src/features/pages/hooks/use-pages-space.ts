'use client';

/**
 * use-pages-space.ts
 *
 * Deep hook encapsulating space scope resolution (Personal Space vs Project Space),
 * URL view filtering, and responsive Pages sidebar state.
 */

import { useState, useMemo, useEffect, useCallback, useRef, useSyncExternalStore } from 'react';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  MEDIA_QUERY_TABLET,
  subscribeMediaQuery,
  useIsTablet,
} from '@/shared/hooks/use-media-query';
import { isProjectSpaceId } from '@/shared/lib/space-scope';
import { STORAGE_KEYS } from '@/config/storage-keys';
import { APP_EVENTS, onAppEvent } from '@/config/events';
import type { PagesFilterTab } from '../components/layout/PagesSidebar';

const emptySubscribe = () => () => {};

function isPagesFilterTab(val: string | null): val is PagesFilterTab {
  return (
    val === 'all' ||
    val === 'recent' ||
    val === 'starred' ||
    val === 'needs-review' ||
    val === 'templates' ||
    val === 'archived' ||
    val === 'trash'
  );
}

function readDesktopSidebarPref(): boolean {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(STORAGE_KEYS.PAGES_SIDEBAR_VISIBLE);
  } catch (_err) {
    // ignore storage errors in restricted environments
  }
  return saved !== null ? saved === 'true' : true;
}

export function usePagesSpace(
  propSpaceId?: string,
  options?: { onOpenCreate?: () => void },
) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const params = useParams<{ spaceId?: string }>();
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const isTablet = useIsTablet();
  const onOpenCreateRef = useRef(options?.onOpenCreate);
  useEffect(() => {
    onOpenCreateRef.current = options?.onOpenCreate;
  }, [options?.onOpenCreate]);

  const routeOrPropSpaceId = propSpaceId || params?.spaceId || '';
  const isProjectMode = Boolean(routeOrPropSpaceId) && isProjectSpaceId(routeOrPropSpaceId);

  const rawView = searchParams.get('view');
  const parsedFilter: PagesFilterTab = isPagesFilterTab(rawView) ? rawView : 'all';
  const activeFilter: PagesFilterTab =
    parsedFilter === 'needs-review' && !isProjectMode ? 'all' : parsedFilter;

  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = useState<boolean>(() =>
    typeof window === 'undefined' ? true : readDesktopSidebarPref(),
  );
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  const setActiveFilter = useCallback(
    (nextTab: PagesFilterTab) => {
      if (isTablet) {
        setIsMobileDrawerOpen(false);
      }
      if (nextTab === activeFilter) return;
      const nextParams = new URLSearchParams(searchParams.toString());
      if (nextTab === 'all') {
        nextParams.delete('view');
      } else {
        nextParams.set('view', nextTab);
      }
      const queryString = nextParams.toString();
      const nextUrl = queryString ? `${pathname}?${queryString}` : pathname;
      router.push(nextUrl, { scroll: false });
    },
    [activeFilter, isTablet, pathname, router, searchParams],
  );

  const spaceId = useMemo(() => {
    if (propSpaceId && isProjectSpaceId(propSpaceId)) return propSpaceId;
    if (params?.spaceId && isProjectSpaceId(params.spaceId)) return params.spaceId;
    return '';
  }, [propSpaceId, params?.spaceId]);

  useEffect(() => {
    if (!params?.spaceId || isProjectMode) return;
    router.replace('/writing', { scroll: false });
  }, [isProjectMode, params?.spaceId, router]);

  useEffect(() => {
    return subscribeMediaQuery(MEDIA_QUERY_TABLET, (matches) => {
      if (matches) {
        setIsMobileDrawerOpen(false);
      }
    });
  }, []);

  useEffect(() => {
    return onAppEvent(APP_EVENTS.TOGGLE_PAGES_SIDEBAR, () => {
      if (isTablet) {
        setIsMobileDrawerOpen((prev) => !prev);
      } else {
        setIsDesktopSidebarOpen((prev) => {
          const next = !prev;
          try {
            localStorage.setItem(STORAGE_KEYS.PAGES_SIDEBAR_VISIBLE, String(next));
          } catch (_err) {
            // ignore storage errors
          }
          return next;
        });
      }
    });
  }, [isTablet]);

  useEffect(() => {
    return onAppEvent(APP_EVENTS.OPEN_NEW_PAGE_MODAL, () => {
      onOpenCreateRef.current?.();
    });
  }, []);

  useEffect(() => {
    if (searchParams.get('create') !== '1') return;
    onOpenCreateRef.current?.();
    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.delete('create');
    const nextQuery = nextParams.toString();
    router.replace(nextQuery ? `${pathname}?${nextQuery}` : pathname, { scroll: false });
  }, [pathname, router, searchParams]);

  const handleToggleSidebar = useCallback(
    (visible: boolean) => {
      if (isTablet) {
        setIsMobileDrawerOpen(visible);
        return;
      }
      setIsDesktopSidebarOpen(visible);
      try {
        localStorage.setItem(STORAGE_KEYS.PAGES_SIDEBAR_VISIBLE, String(visible));
      } catch (_err) {
        // ignore storage errors
      }
    },
    [isTablet],
  );

  const isSidebarVisible = isTablet ? isMobileDrawerOpen : isDesktopSidebarOpen;

  return {
    router,
    spaceId,
    isProjectMode,
    mounted,
    isSidebarVisible,
    handleToggleSidebar,
    activeFilter,
    setActiveFilter,
  };
}
