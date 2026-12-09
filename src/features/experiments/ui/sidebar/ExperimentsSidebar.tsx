'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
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
import { SystemNavSection } from './SystemNavSection';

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
  const [isMounted, setIsMounted] = useState(false);
  const isTablet = useIsTablet();

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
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

  if (!isSidebarOpen) return null;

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
        />
      </div>

      <div className="flex-1 min-h-0 flex flex-col p-2.5 pt-2.5 pb-1">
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
          <SystemNavSection onItemSelected={handleMobileItemClick} />
        </nav>
      </div>

      <SidebarResizer
        width={sidebarWidth}
        setWidth={setSidebarWidth}
        isDragging={isDragging}
        onMouseDown={handleMouseDown}
      />
    </>
  );

  const mobileDrawer =
    isTablet && isMounted && typeof document !== 'undefined'
      ? createPortal(
          <div className="lg:hidden">
            <button
              type="button"
              aria-label="Close experiments sidebar"
              className="fixed inset-0 z-40 bg-black/50 cursor-pointer animate-in fade-in duration-200"
              onClick={() => setSidebarOpen(false)}
            />
            <aside
              aria-label="Experiments navigation"
              style={{
                width: `min(${sidebarWidth}px, calc(100vw - 3rem))`,
                minWidth: '200px',
                maxWidth: '380px',
              }}
              className="fixed inset-y-0 left-0 z-50 h-full border-r border-border bg-background flex flex-col select-none shrink-0 shadow-raised-200 animate-in slide-in-from-left duration-200"
            >
              {sidebarContent}
            </aside>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      {mobileDrawer}
      {!isTablet && (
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
      )}
    </>
  );
}
