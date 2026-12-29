'use client';

import React, { useEffect, useState } from 'react';
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from '@/shared/components/ui/sheet';
import {
  MEDIA_QUERY_TABLET,
  subscribeMediaQuery,
  useIsTablet,
} from '@/shared/hooks/use-media-query';
import { usePanelResize } from '@/shared/hooks/use-panel-resize';
import { useExperimentsUIStore } from '../../core/store/ui.store';
import type { ExperimentItem } from '../../types/group.types';
import { GroupNavSection } from './GroupNavSection';
import { SidebarHeader } from './SidebarHeader';
import { SidebarResizer } from './SidebarResizer';
import {
  SystemNavSection,
  buildDefaultVisibleFeatures,
} from './SystemNavSection';

const SIDEBAR_FEATURES_STORAGE_KEY = 'flux:experiments:sidebar-features';

function readVisibleFeatures(): Record<string, boolean> {
  const defaults = buildDefaultVisibleFeatures();
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(SIDEBAR_FEATURES_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return defaults;
    const merged = { ...defaults };
    for (const key of Object.keys(defaults)) {
      if (typeof parsed[key] === 'boolean') {
        merged[key] = parsed[key];
      }
    }
    return merged;
  } catch {
    return defaults;
  }
}

interface ExperimentsSidebarProps {
  spaceName: string;
  groups: ExperimentItem[];
  canEdit: boolean;
}

export function ExperimentsSidebar({
  spaceName,
  groups,
  canEdit,
}: ExperimentsSidebarProps) {
  const isSidebarOpen = useExperimentsUIStore((s) => s.isSidebarOpen);
  const setSidebarOpen = useExperimentsUIStore((s) => s.setSidebarOpen);
  const toggleSidebar = useExperimentsUIStore((s) => s.toggleSidebar);
  const sidebarWidth = useExperimentsUIStore((s) => s.sidebarWidth);
  const setSidebarWidth = useExperimentsUIStore((s) => s.setSidebarWidth);
  const openModal = useExperimentsUIStore((s) => s.openModal);

  const [groupSearch, setGroupSearch] = useState('');
  const [visibleFeatures, setVisibleFeatures] = useState<Record<string, boolean>>(readVisibleFeatures);
  const isTablet = useIsTablet();

  const handleToggleFeature = (featureId: string) => {
    setVisibleFeatures((prev) => {
      const next = { ...prev, [featureId]: !(prev[featureId] !== false) };
      try {
        window.localStorage.setItem(SIDEBAR_FEATURES_STORAGE_KEY, JSON.stringify(next));
      } catch (_err) {
        // Local storage can be unavailable in restricted/private browser contexts.
      }
      return next;
    });
  };

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    if (window.matchMedia(MEDIA_QUERY_TABLET).matches) {
      setSidebarOpen(false);
    }
    return subscribeMediaQuery(MEDIA_QUERY_TABLET, (matches) => {
      if (matches) {
        setSidebarOpen(false);
      }
    });
  }, [setSidebarOpen]);

  const { isDragging, handleMouseDown } = usePanelResize({
    width: sidebarWidth,
    setWidth: setSidebarWidth,
    direction: 'right',
    minWidth: 200,
    maxWidth: 400,
  });

  const handleMobileItemClick = () => {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia(MEDIA_QUERY_TABLET).matches
    ) {
      setSidebarOpen(false);
    }
  };

  const sidebarContent = (
    <>
      <div className="h-11 px-2.5 flex items-center shrink-0">
        <SidebarHeader
          searchQuery={groupSearch}
          onSearchChange={setGroupSearch}
          canEdit={canEdit}
          onCreateGroup={() => openModal('create-group')}
          onToggleCollapse={toggleSidebar}
          visibleFeatures={visibleFeatures}
          onToggleFeature={handleToggleFeature}
        />
      </div>

      <div className="flex-1 min-h-0 flex flex-col p-3 pt-3 pb-2">
        <nav
          aria-label="Experiments navigation"
          className="flex-1 overflow-x-hidden overflow-y-auto flex flex-col gap-0.5 scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
        >
          <GroupNavSection
            spaceName={spaceName}
            groups={groups}
            searchQuery={groupSearch}
            canEdit={canEdit}
            onItemSelected={handleMobileItemClick}
          />
          <SystemNavSection
            visibleFeatures={visibleFeatures}
            onItemSelected={handleMobileItemClick}
          />
        </nav>
      </div>

      {!isTablet && (
        <SidebarResizer
          width={sidebarWidth}
          setWidth={setSidebarWidth}
          isDragging={isDragging}
          onMouseDown={handleMouseDown}
        />
      )}
    </>
  );

  if (isTablet) {
    return (
      <Sheet open={isSidebarOpen} onOpenChange={setSidebarOpen}>
        <SheetContent
          side="left"
          showCloseButton={false}
          className="p-0 w-[min(280px,calc(100vw-3rem))] max-w-[380px] flex flex-col select-none bg-background border-r border-border"
        >
          <SheetTitle className="sr-only">Experiments navigation</SheetTitle>
          {sidebarContent}
        </SheetContent>
      </Sheet>
    );
  }

  if (!isSidebarOpen) return null;

  return (
    <aside
      aria-label="Experiments navigation"
      style={{
        width: `${sidebarWidth}px`,
        minWidth: '200px',
        maxWidth: '380px',
      }}
      className="hidden lg:flex relative z-20 h-full border-r border-border bg-transparent flex-col select-none shrink-0"
    >
      {sidebarContent}
    </aside>
  );
}
