'use client';

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useParams, usePathname } from "next/navigation";
import { PanelLeft } from "lucide-react";

import ProjectsSidebar from '@/features/projects/shell/components/Sidebar';
import { useWebSpaceBootstrap } from '@/features/shell/hooks/use-web-bff';
import {
  MEDIA_QUERY_TABLET,
  subscribeMediaQuery,
  useIsTablet,
} from '@/shared/hooks/use-media-query';
import { STORAGE_KEYS } from '@/config/storage-keys';
import { APP_EVENTS, onAppEvent } from '@/config/events';
import { Button } from "@/shared/components/ui/button";

function readSavedSidebarPreference(): boolean | null {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(STORAGE_KEYS.PROJECT_SIDEBAR_VISIBLE);
  } catch (_err) {
    // Ignore storage access errors in restricted environments
  }
  return saved === null ? null : saved === 'true';
}

function saveSidebarPreference(visible: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEYS.PROJECT_SIDEBAR_VISIBLE, String(visible));
  } catch (_err) {
    // Ignore storage access errors in restricted environments
  }
}

export default function ProjectsLayout({ children }: { children?: React.ReactNode }) {
  const isTablet = useIsTablet();
  const [isSidebarVisible, setIsSidebarVisible] = useState(true);
  const [mounted, setMounted] = useState(false);
  const pathname = usePathname();
  const params = useParams();
  const activeProjectId =
    typeof params?.projectId === 'string' ? params.projectId : undefined;
  useWebSpaceBootstrap(activeProjectId);

  useEffect(() => {
    setMounted(true);
    const isCompact =
      typeof window.matchMedia === 'function'
        ? window.matchMedia(MEDIA_QUERY_TABLET).matches
        : window.innerWidth < 1024;
    const saved = readSavedSidebarPreference();
    setIsSidebarVisible(isCompact ? false : (saved ?? true));

    return subscribeMediaQuery(MEDIA_QUERY_TABLET, (matches) => {
      if (matches) {
        setIsSidebarVisible(false);
      } else {
        setIsSidebarVisible(readSavedSidebarPreference() ?? true);
      }
    });
  }, []);

  // Auto-close sidebar on route change on tablet/mobile viewports
  useEffect(() => {
    const isCompact =
      typeof window.matchMedia === 'function'
        ? window.matchMedia(MEDIA_QUERY_TABLET).matches
        : window.innerWidth < 1024;
    if (isCompact) {
      setIsSidebarVisible(false);
    }
  }, [pathname]);

  // Global event listener for header menu toggle button
  useEffect(() => {
    const handleToggleEvent = () => {
      setIsSidebarVisible((prev) => !prev);
    };
    return onAppEvent(APP_EVENTS.TOGGLE_PROJECT_SIDEBAR, handleToggleEvent);
  }, []);

  const handleToggleSidebar = (visible: boolean) => {
    setIsSidebarVisible(visible);
    if (!isTablet && window.innerWidth >= 1024) {
      saveSidebarPreference(visible);
    }
  };

  const mobileDrawer =
    mounted && isTablet && isSidebarVisible && typeof document !== 'undefined'
      ? createPortal(
          <div className="lg:hidden">
            <button
              type="button"
              aria-label="Close project sidebar"
              className="fixed inset-0 z-40 bg-black/50 cursor-pointer animate-in fade-in duration-200"
              onClick={() => handleToggleSidebar(false)}
            />
            <aside
              aria-label="Project navigation"
              className="fixed inset-y-0 left-0 z-50 h-full w-60 max-w-[calc(100vw-3rem)] border-r border-border bg-background shadow-raised-200 flex flex-col animate-in slide-in-from-left duration-200"
            >
              <ProjectsSidebar onToggle={() => handleToggleSidebar(false)} />
            </aside>
          </div>,
          document.body,
        )
      : null;

  return (
    <div className="relative flex h-full min-h-0 min-w-0">
      {mobileDrawer}

      {/* Desktop Inline Project Sidebar Panel */}
      {!isTablet && (
        <aside
          aria-label="Project navigation"
          className={`hidden lg:block relative h-full shrink-0 overflow-hidden transition-[width] duration-200 ease-out bg-transparent ${
            isSidebarVisible
              ? 'w-60 border-r border-border'
              : 'w-0 border-r-0 pointer-events-none'
          }`}
        >
          <div className="h-full w-60 bg-transparent">
            <ProjectsSidebar onToggle={() => handleToggleSidebar(false)} />
          </div>
        </aside>
      )}

      <div
        className="@container flex-1 min-w-0 flex flex-col h-full bg-transparent relative min-h-0"
        style={
          {
            '--header-offset': isTablet || !isSidebarVisible ? '46px' : '0px',
          } as React.CSSProperties
        }
      >
        {!isSidebarVisible && (
          <div className="absolute top-2 left-2.5 z-30">
            <Button
              type="button"
              onClick={() => handleToggleSidebar(true)}
              aria-label="Open project sidebar"
              title="Open project sidebar"
              variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent relative flex size-7 items-center justify-center rounded-md text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden"
            >
              <PanelLeft className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
            </Button>
          </div>
        )}
        <div className="relative flex-1 min-h-0 min-w-0 flex flex-col">
          <div className="h-full w-full min-w-0 flex-1 min-h-0 flex flex-col">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
