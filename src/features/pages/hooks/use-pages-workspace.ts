'use client';

/**
 * use-pages-workspace.ts
 *
 * Deep hook encapsulating workspace scope resolution (personal vs project space),
 * project route canonicalization, and responsive Pages sidebar state.
 */

import { useState, useMemo, useEffect, useCallback } from 'react';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useSpaceStore } from '@/features/shell/store/space.store';
import { MEDIA_QUERY_TABLET, subscribeMediaQuery } from '@/shared/hooks/use-media-query';
import { STORAGE_KEYS } from '@/config/storage-keys';
import { APP_EVENTS, onAppEvent } from '@/config/events';
import type { PagesFilterTab } from '../components/layout/PagesSidebar';

const VALID_FILTER_TABS: ReadonlySet<string> = new Set<PagesFilterTab>([
  'all',
  'recent',
  'favorites',
  'needs-review',
  'templates',
  'archived',
  'trash',
]);

function readDesktopSidebarPref(): boolean {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(STORAGE_KEYS.PAGES_SIDEBAR_VISIBLE);
  } catch (_err) {
    // ignore storage errors in restricted environments
  }
  return saved !== null ? saved === 'true' : true;
}

export function usePagesWorkspace(propSpaceId?: string) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const params = useParams() as { projectId?: string };
  const activeSpace = useSpaceStore((s) => s.activeSpace);

  const rawView = searchParams.get('view');
  const activeFilter: PagesFilterTab =
    rawView && VALID_FILTER_TABS.has(rawView) ? (rawView as PagesFilterTab) : 'all';

  const setActiveFilter = useCallback(
    (nextTab: PagesFilterTab) => {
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
    [activeFilter, pathname, router, searchParams],
  );

  const [isSidebarVisible, setIsSidebarVisible] = useState(true);
  const [mounted, setMounted] = useState(false);

  const isProjectMode = Boolean(
    propSpaceId ||
      params?.projectId ||
      (activeSpace.type === 'project' && activeSpace.spaceId),
  );

  const spaceId = useMemo(() => {
    if (propSpaceId) return propSpaceId;
    if (params?.projectId) return params.projectId;
    if (activeSpace.type === 'project' && activeSpace.spaceId) {
      return activeSpace.spaceId;
    }
    return '';
  }, [propSpaceId, params?.projectId, activeSpace.type, activeSpace.spaceId]);

  useEffect(() => {
    if (!propSpaceId && !params?.projectId && activeSpace.type === 'project' && spaceId) {
      router.replace(`/projects/${spaceId}/pages`);
    }
  }, [propSpaceId, params?.projectId, activeSpace.type, spaceId, router]);

  useEffect(() => {
    setMounted(true);
    const isTabletViewport = window.matchMedia(MEDIA_QUERY_TABLET).matches;
    setIsSidebarVisible(isTabletViewport ? false : readDesktopSidebarPref());

    return subscribeMediaQuery(MEDIA_QUERY_TABLET, (matches) => {
      setIsSidebarVisible(matches ? false : readDesktopSidebarPref());
    });
  }, []);

  useEffect(() => {
    if (window.innerWidth < 1024) {
      setIsSidebarVisible(false);
    }
  }, [pathname]);

  useEffect(() => {
    return onAppEvent(APP_EVENTS.TOGGLE_PAGES_SIDEBAR, () => {
      setIsSidebarVisible((prev) => !prev);
    });
  }, []);

  const handleToggleSidebar = useCallback((visible: boolean) => {
    setIsSidebarVisible(visible);
    if (window.innerWidth >= 1024) {
      try {
        localStorage.setItem(STORAGE_KEYS.PAGES_SIDEBAR_VISIBLE, String(visible));
      } catch (_err) {
        // ignore storage errors
      }
    }
  }, []);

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
