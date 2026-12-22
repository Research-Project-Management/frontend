'use client';

/**
 * Topbar.tsx
 *
 * Topbar & Menubar (Block 7: UI Shell Layer).
 * Location: `features/editor/core/shell/Topbar.tsx`
 *
 * Layout:
 * - Left: Back to Projects / Logo, Menubar (File, Edit, Insert, View, Format).
 * - Center: Project Title (click to rename / dropdown).
 * - Right: Saving status, History button, Layout switcher, Collaborator avatars.
 *
 * (Note: Settings is hosted in the left ActivityBar icon; Mode switcher is located at top-left of Editor Pane).
 */

import React, { useCallback } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  History,
  PanelLeft,
  Home,
  Minimize2,
} from 'lucide-react';

import { Menubar } from "@/shared/components/ui/menubar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/shared/components/ui/tooltip";
import { cn } from '@/shared/lib/utils';

import FileMenu from './topbar/FileMenu';
import EditMenu from './topbar/EditMenu';
import InsertMenu from './topbar/InsertMenu';
import ViewMenu from './topbar/ViewMenu';
import FormatMenu from './topbar/FormatMenu';
import HelpMenu from './topbar/HelpMenu';
import LayoutSwitcher from './topbar/LayoutSwitcher';
import ProjectTitleDropdown from './topbar/ProjectTitleDropdown';
import CollaboratorAvatarStack from './topbar/CollaboratorAvatarStack';

import { editorCommandBus } from '../core/bus/command-bus';
import { buildBackToPagesHref } from '../core/coordinator/editor-scope';
import { sessionCoordinator } from '../core/coordinator/session.coordinator';
import { useSettingsStore } from '../core/store/settings.store';
import { useWorkspaceStore } from '../core/store/workspace.store';
import { Button } from '@/shared/components/ui/button';

export function Topbar() {
  const params = useParams<{ projectId?: string; pageId?: string }>();
  const routeProjectId = params?.projectId;
  const homeHref = buildBackToPagesHref(routeProjectId);

  const isHistoryOpen = useSettingsStore((s) => s.isHistoryOpen);

  const isPdfDetached = useWorkspaceStore((s) => s.isPdfDetached);

  const handleToggleHistory = useCallback(async () => {
    await sessionCoordinator.flushAllPending();
    editorCommandBus.dispatch({ type: 'history:open' });
  }, []);

  return (
      <nav
        aria-label="Editor toolbar"
        className="relative grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] h-10 items-center gap-2 px-2.5 py-0.5 bg-background border-b border-border shrink-0 z-30 select-none"
      >
        {/* ── Left: Back / Logo, Full Menubar ── */}
        <div className="col-start-1 flex items-center min-w-0 justify-self-start gap-1">
          {/* Mobile sidebar drawer trigger */}
          <Button variant="ghost"
            type="button"
            onClick={() => editorCommandBus.dispatch({ type: 'sidebar:toggle-panel', panel: 'Files' })}
            title="Open Explorer & Tools"
            aria-label="Open Explorer & Tools"
            className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-1.5 text-inherit whitespace-normal md:hidden relative flex items-center justify-center p-1.5 rounded-md text-foreground hover:bg-sidebar-hover transition-colors mr-0.5 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring after:absolute after:-inset-1.5 after:content-['']"
          >
            <PanelLeft className="size-4 shrink-0" />
          </Button>

          {/* Logo / Back to Pages */}
          <Tooltip>
            <TooltipTrigger asChild>
              <Link
                href={homeHref}
                aria-label="Back to Pages"
                className="group relative flex size-7 items-center justify-center rounded-md hover:bg-sidebar-hover transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0 cursor-pointer"
              >
                <img
                  src="/Flux.svg"
                  width={18}
                  height={18}
                  className="size-4.5 shrink-0 transition-opacity duration-150 group-hover:opacity-0"
                  alt="Flux"
                />
                <Home
                  className="size-3.5 shrink-0 text-foreground transition-opacity duration-150 absolute opacity-0 group-hover:opacity-100"
                  strokeWidth={1.75}
                />
              </Link>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6} className="text-xs">
              Back to Pages
            </TooltipContent>
          </Tooltip>

          {/* Desktop Menubar: editor actions plus the Help placeholder. */}
          <Menubar className="h-7 border-none bg-transparent p-0 gap-0.5 shadow-none hidden lg:flex text-12">
            <FileMenu />
            <EditMenu />
            <InsertMenu />
            <ViewMenu />
            <FormatMenu />
            <HelpMenu />
          </Menubar>
        </div>

        {/* ── Center: Project Title Dropdown (true horizontal center via 1fr / auto / 1fr grid) ── */}
        <div className="col-start-2 min-w-0 max-w-[420px] flex items-center justify-center justify-self-center pointer-events-auto">
          <ProjectTitleDropdown />
        </div>

        {/* ── Right: Collaborators, History, Layout ── */}
        <div className="col-start-3 flex items-center gap-1 sm:gap-1.5 shrink-0 justify-self-end">
          {/* Collaborator Presence Avatar Stack (Before Action Buttons) */}
          <CollaboratorAvatarStack />

          {/* History Button (Top Right) */}
          <Button variant="ghost"
            type="button"
            onClick={handleToggleHistory}
            aria-label="History (revisions)"
            className={cn('px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-2 text-inherit whitespace-normal hover:bg-background', "relative before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden flex items-center gap-1.5 h-7 px-2 sm:px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring select-none",
              isHistoryOpen
                ? "bg-background text-foreground font-semibold"
                : "text-foreground/80 hover:text-foreground hover:bg-sidebar-hover"
            )}
          >
            <History className="size-3.5 shrink-0" />
            <span className="hidden sm:inline">History</span>
          </Button>

          {/* Re-attach PDF Button (Visible when preview is detached to separate tab) */}
          {isPdfDetached && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="outline"
                  type="button"
                  onClick={() => editorCommandBus.dispatch({ type: 'preview:attach' })}
                  aria-label="Re-attach PDF to editor"
                  className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-2.5 whitespace-normal flex items-center gap-1.5 h-7 px-2.5 rounded-md text-xs font-medium border border-border bg-background hover:bg-muted text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring select-none"
                >
                  <Minimize2 className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="hidden md:inline">Re-attach PDF</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={6} className="text-xs">
                Re-attach PDF preview
              </TooltipContent>
            </Tooltip>
          )}

          {/* Layout Switcher (Top Right) */}
          <LayoutSwitcher />
        </div>
      </nav>
  );
}

export default Topbar;
