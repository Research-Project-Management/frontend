'use client';

import React from 'react';
import {
  Award,
  Box,
  ClipboardCheck,
  Database,
  FlaskConical,
  Folder,
  GitCompare,
  KeyRound,
  PanelLeft,
  PanelRight,
  Sliders,
  Star,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { useIsTablet } from '@/shared/hooks/use-media-query';
import { Button } from '@/shared/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { useExperimentsUIStore } from '../../core/store/ui.store';
import { getViewHeaderMeta } from '../../core/view-models/group.vm';
import type { ExperimentsViewId } from '../../types/common.types';
import type { ExperimentItem } from '../../types/group.types';
import { GroupBreadcrumbSwitcher } from './GroupBreadcrumbSwitcher';
import { RunDisplayPopover } from './RunDisplayPopover';
import { RunFilterPopover } from './RunFilterPopover';
import { TopbarActionMenu } from './TopbarActionMenu';
import { TopbarSearch } from './TopbarSearch';

const VIEW_ICON_MAP: Record<ExperimentsViewId, LucideIcon> = {
  'all-runs': FlaskConical,
  starred: Star,
  benchmarks: Award,
  'compare-runs': GitCompare,
  sweeps: Sliders,
  artifacts: Database,
  protocols: ClipboardCheck,
  capsules: Box,
  tokens: KeyRound,
  trash: Trash2,
};

interface ExperimentsTopbarProps {
  spaceName: string;
  groups: ExperimentItem[];
  activeGroup: ExperimentItem | null;
  availableDevices: string[];
  availableTags?: string[];
  availableMetricKeys?: string[];
  availableParamKeys?: string[];
  hasActiveFilters: boolean;
  canEdit: boolean;
  onExportCsv?: () => void;
  hasTrashItems?: boolean;
  isEmptyingTrash?: boolean;
  onEmptyTrash?: () => void | Promise<unknown>;
  toolbarSlot?: React.ReactNode;
}

export function ExperimentsTopbar({
  spaceName,
  groups,
  activeGroup,
  availableDevices,
  availableTags = [],
  availableMetricKeys = [],
  availableParamKeys = [],
  hasActiveFilters,
  canEdit,
  onExportCsv,
  hasTrashItems = false,
  isEmptyingTrash = false,
  onEmptyTrash,
  toolbarSlot,
}: ExperimentsTopbarProps) {
  const activeView = useExperimentsUIStore((s) => s.activeView);
  const setActiveView = useExperimentsUIStore((s) => s.setActiveView);
  const selectedGroupId = useExperimentsUIStore((s) => s.selectedGroupId);
  const setSelectedGroupId = useExperimentsUIStore((s) => s.setSelectedGroupId);
  const selectedRunCount = useExperimentsUIStore((s) => s.selectedRunIds.size);
  const compareRunCount = useExperimentsUIStore((s) => s.compareRunIds.length);
  const isSidebarOpen = useExperimentsUIStore((s) => s.isSidebarOpen);
  const toggleSidebar = useExperimentsUIStore((s) => s.toggleSidebar);
  const isInspectorOpen = useExperimentsUIStore((s) => s.isInspectorOpen);
  const activeRunId = useExperimentsUIStore((s) => s.activeRunId);
  const toggleInspector = useExperimentsUIStore((s) => s.toggleInspector);

  const isTablet = useIsTablet();
  const meta = getViewHeaderMeta(activeView, activeGroup);
  const ViewIcon = VIEW_ICON_MAP[activeView];

  const showInspectorControl = meta.isRunsCatalog;

  return (
    <header
      className="relative flex items-center justify-between border-b border-border bg-background px-3 sm:px-4 h-11 sticky top-0 z-10 shrink-0 select-none overflow-hidden min-w-0"
      style={{ paddingLeft: 'max(0.75rem, var(--header-offset, 0px))' }}
    >
      {/* Left: Sidebar Toggle + Breadcrumbs / Title */}
      <div className="flex flex-1 items-center gap-2.5 min-w-0 mr-2">
        {(isTablet || !isSidebarOpen) && (
          <div className="flex items-center gap-1.5 -ml-1 mr-0.5 shrink-0">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={toggleSidebar}
                  aria-label={isSidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
                  aria-expanded={isSidebarOpen}
                  className="size-8 rounded-md text-foreground hover:bg-muted cursor-pointer transition-colors select-none shrink-0 relative before:absolute before:-inset-1.5 md:before:hidden"
                >
                  <PanelLeft className="size-4 text-foreground shrink-0" strokeWidth={1.5} />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" align="start" sideOffset={6}>
                {isSidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
              </TooltipContent>
            </Tooltip>
            <div className="h-4 w-px bg-border shrink-0" aria-hidden="true" />
          </div>
        )}

        {activeGroup && activeView === 'all-runs' ? (
          <nav aria-label="Breadcrumbs" className="flex items-center gap-1 sm:gap-1.5 min-w-0">
            <Button variant="ghost"
              type="button"
              onClick={() => {
                setSelectedGroupId(null);
                setActiveView('all-runs');
              }}
              className="flex items-center gap-1.5 h-7 px-1.5 rounded-md text-13 font-medium text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary shrink-0 py-0 has-[>svg]:px-1.5 whitespace-normal"
            >
              <FlaskConical className="size-4 text-foreground shrink-0" strokeWidth={1.5} />
              <span className="truncate max-w-[140px] sm:max-w-[180px]">{spaceName}</span>
            </Button>

            <GroupBreadcrumbSwitcher
              groups={groups}
              activeGroupId={activeGroup.id}
              onSelectGroup={(id) => {
                setSelectedGroupId(id);
                setActiveView('all-runs');
              }}
            />

            <div className="flex items-center gap-2 h-7 px-1 min-w-0">
              <Folder className="size-4 text-foreground shrink-0" strokeWidth={1.75} />
              <h1 className="text-sm font-semibold tracking-tight text-foreground truncate">
                {activeGroup.name}
              </h1>
            </div>
          </nav>
        ) : (
          <div className="flex items-center gap-2 h-7 px-1 min-w-0">
            <ViewIcon className="size-4 text-foreground shrink-0" strokeWidth={1.75} />
            <h1 className="text-sm font-semibold tracking-tight text-foreground truncate">
              {activeView === 'all-runs' ? spaceName : meta.title}
            </h1>
          </div>
        )}
      </div>

      {/* Right: Search -> Filter -> Display -> Primary Action -> Inspector Toggle */}
      <div className="flex items-center gap-2.5 shrink-0">
        <TopbarSearch placeholder={meta.searchPlaceholder} />

        {meta.isRunsCatalog && activeView !== 'trash' && (
          <RunFilterPopover
            availableDevices={availableDevices}
            availableTags={availableTags}
            availableMetricKeys={availableMetricKeys}
            availableParamKeys={availableParamKeys}
            hasActiveFilters={hasActiveFilters}
          />
        )}

        {meta.isRunsCatalog && (
          <RunDisplayPopover
            onExportCsv={activeView !== 'trash' ? onExportCsv : undefined}
          />
        )}

        {toolbarSlot}

        <TopbarActionMenu
          activeView={activeView}
          selectedGroupId={selectedGroupId}
          selectedRunCount={activeView === 'compare-runs' ? compareRunCount : selectedRunCount}
          canEdit={canEdit}
          hasTrashItems={hasTrashItems}
          isEmptyingTrash={isEmptyingTrash}
          onEmptyTrash={onEmptyTrash}
        />

        {showInspectorControl && (isTablet || !isInspectorOpen) && (
          <div className="flex items-center gap-1 ml-0.5 -mr-1 sm:-mr-2">
            <div className="h-4 w-px bg-border shrink-0" aria-hidden="true" />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={toggleInspector}
                  disabled={!activeRunId}
                  aria-label={isInspectorOpen ? 'Collapse inspector' : 'Expand inspector'}
                  aria-expanded={isInspectorOpen}
                  className="size-8 rounded-md text-foreground hover:bg-muted cursor-pointer transition-colors select-none shrink-0 relative before:absolute before:-inset-1.5 md:before:hidden disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
                >
                  <PanelRight className="size-4 text-foreground shrink-0" strokeWidth={1.5} />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" align="end" sideOffset={6}>
                {!activeRunId
                  ? 'Select a run to open inspector'
                  : isInspectorOpen
                    ? 'Collapse inspector'
                    : 'Expand inspector'}
              </TooltipContent>
            </Tooltip>
          </div>
        )}
      </div>
    </header>
  );
}
