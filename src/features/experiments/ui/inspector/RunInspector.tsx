'use client';

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { X } from 'lucide-react';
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
import { cn } from '@/shared/lib/utils';
import { useExperimentsUIStore } from '../../core/store/ui.store';
import { useProtocolsCoordinator } from '../../subsystems/reproducibility/core/repro.coordinator';
import { useSweepsCoordinator } from '../../subsystems/sweeps/core/sweep.coordinator';
import type { InspectorSectionId } from '../../types/common.types';
import type { ExperimentItem } from '../../types/group.types';
import type { ExperimentRunItem } from '../../types/run.types';
import { GroupInspectorPanel } from './GroupInspectorPanel';
import { InspectorRail } from './InspectorRail';
import { RunInspectorSections } from './RunInspectorSections';

import { Button } from '@/shared/components/ui/button';
interface RunInspectorProps {
  spaceId: string | null;
  isProject?: boolean;
  run: ExperimentRunItem | null;
  activeGroup?: ExperimentItem | null;
  canEdit: boolean;
}

const emptySubscribe = () => () => {};

const INITIAL_EXPANDED_SECTIONS: Record<InspectorSectionId, boolean> = {
  overview: true,
  tags: false,
  notes: false,
  params: false,
  metrics: false,
  diagnostics: false,
  artifacts: false,
  logs: false,
};

export function RunInspector(props: RunInspectorProps) {
  const setInspectorOpen = useExperimentsUIStore((s) => s.setInspectorOpen);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    if (window.matchMedia(MEDIA_QUERY_TABLET).matches) {
      setInspectorOpen(false);
    }
    return subscribeMediaQuery(MEDIA_QUERY_TABLET, (matches) => {
      if (matches) {
        setInspectorOpen(false);
      }
    });
  }, [setInspectorOpen]);

  return <RunInspectorContent {...props} />;
}

function RunInspectorContent({
  spaceId,
  isProject = false,
  run,
  activeGroup = null,
  canEdit,
}: RunInspectorProps) {
  const isInspectorOpen = useExperimentsUIStore((s) => s.isInspectorOpen);
  const setInspectorOpen = useExperimentsUIStore((s) => s.setInspectorOpen);
  const width = useExperimentsUIStore((s) => s.inspectorWidth);
  const setInspectorWidth = useExperimentsUIStore((s) => s.setInspectorWidth);
  const toggleInspector = useExperimentsUIStore((s) => s.toggleInspector);
  const activeSection = useExperimentsUIStore((s) => s.activeInspectorSection);
  const setActiveSection = useExperimentsUIStore((s) => s.setActiveInspectorSection);

  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const isTablet = useIsTablet();
  const scrollRef = useRef<HTMLDivElement>(null);

  const [expanded, setExpanded] = useState(INITIAL_EXPANDED_SECTIONS);
  const initializedRunIdRef = useRef<string | null>(null);
  const runId = run?.id;

  useEffect(() => {
    if (!runId) {
      initializedRunIdRef.current = null;
      return;
    }

    if (initializedRunIdRef.current === runId) return;

    initializedRunIdRef.current = runId;
    setExpanded(INITIAL_EXPANDED_SECTIONS);
    setActiveSection('overview');
  }, [runId, setActiveSection]);

  const { isDragging, handleMouseDown } = usePanelResize({
    width,
    setWidth: setInspectorWidth,
    direction: 'left',
    minWidth: 260,
    maxWidth: 640,
  });

  const { allSweeps } = useSweepsCoordinator(spaceId, null, {
    enabled: isInspectorOpen,
  });
  const { allProtocols } = useProtocolsCoordinator(spaceId, {
    enabled: isInspectorOpen,
  });

  const toggleSection = (section: InspectorSectionId) => {
    setExpanded((prev) => ({ ...prev, [section]: !prev[section] }));
  };

  const expandSection = (section: InspectorSectionId) => {
    setExpanded((prev) => ({ ...prev, [section]: true }));
  };

  const handleSelectRailSection = useCallback(
    (section: InspectorSectionId) => {
      setActiveSection(section);
      setExpanded((prev) => ({ ...prev, [section]: true }));
      requestAnimationFrame(() => {
        const container = scrollRef.current;
        const target = document.getElementById(`exp-inspector-section-${section}`);
        if (container && target) {
          const cRect = container.getBoundingClientRect();
          const tRect = target.getBoundingClientRect();
          container.scrollTo({
            top: Math.max(0, container.scrollTop + (tRect.top - cRect.top)),
            behavior: 'smooth',
          });
        }
      });
    },
    [setActiveSection],
  );

  const inspectorBody = run ? (
    <RunInspectorSections
      key={run.id}
      spaceId={spaceId}
      isProject={isProject}
      hideGroup={Boolean(activeGroup)}
      run={run}
      sweeps={allSweeps}
      protocols={allProtocols}
      canEdit={canEdit}
      isInspectorOpen={isInspectorOpen}
      expanded={expanded}
      onToggleSection={toggleSection}
      onExpandSection={expandSection}
      scrollRef={scrollRef}
      onClose={() => setInspectorOpen(false)}
    />
  ) : activeGroup ? (
    <GroupInspectorPanel
      key={activeGroup.id}
      spaceId={spaceId}
      isProject={isProject}
      group={activeGroup}
      protocols={allProtocols}
      canEdit={canEdit}
      isTablet={isTablet}
      scrollRef={scrollRef}
      onClose={() => setInspectorOpen(false)}
    />
  ) : (
    <>
      <div className="sticky top-0 z-10 h-11 px-2.5 flex items-center justify-between border-b border-border bg-background shrink-0 select-none">
        <span className="text-12 font-semibold text-foreground px-1">Inspector</span>
        {isTablet && (
          <Button variant="ghost" size="icon-sm"
            type="button"
            onClick={() => setInspectorOpen(false)}
            aria-label="Close inspector"
            className="relative size-7 flex items-center justify-center rounded-md hover:bg-muted text-foreground cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden"
          >
            <X className="size-4 shrink-0" strokeWidth={1.5} />
          </Button>
        )}
      </div>
      <div className="flex flex-1 flex-col items-center justify-center p-6 text-center gap-1.5 select-none">
        <p className="text-13 font-semibold text-foreground">No run selected</p>
        <p className="text-12 text-muted-foreground leading-relaxed max-w-[220px]">
          Select an experiment run from the table to inspect metrics, hyperparameters, and logs.
        </p>
      </div>
    </>
  );

  const railMode = run ? 'run' : activeGroup ? 'group' : 'empty';

  const mobileDrawer = isTablet ? (
    <Sheet open={isInspectorOpen && isMounted} onOpenChange={setInspectorOpen}>
      <SheetContent
        side="right"
        showCloseButton={false}
        aria-describedby={undefined}
        className="w-[calc(100vw-24px)] sm:max-w-md h-full p-0 gap-0 border-l border-border bg-background flex flex-row shadow-raised-200"
      >
        <SheetTitle className="sr-only">
          {run
            ? `Run inspector: ${run.name}`
            : activeGroup
              ? `Group inspector: ${activeGroup.name}`
              : 'Run inspector'}
        </SheetTitle>
        <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
          {inspectorBody}
        </div>
        <InspectorRail
          activeSection={activeSection}
          onSelectSection={handleSelectRailSection}
          isInspectorOpen={isInspectorOpen}
          onToggleInspector={() => setInspectorOpen(false)}
          mode={railMode}
          hideToggle
        />
      </SheetContent>
    </Sheet>
  ) : null;

  return (
    <>
      {mobileDrawer}
      {!isTablet && isInspectorOpen && (
        <div className="hidden lg:flex h-full min-h-full self-stretch shrink-0 select-none">
          <aside
            style={{ width: `${width}px` }}
            className={cn(
              'relative h-full min-h-full self-stretch border-l border-border bg-background flex flex-col shrink-0 select-text',
              isDragging && 'select-none transition-none',
            )}
          >
            <div
              role="separator"
              aria-orientation="vertical"
              aria-valuenow={width}
              aria-valuemin={260}
              aria-valuemax={640}
              aria-label="Resize run inspector"
              tabIndex={0}
              onMouseDown={handleMouseDown}
              onDoubleClick={() => setInspectorWidth(320)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  setInspectorWidth(width + 16);
                } else if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  setInspectorWidth(width - 16);
                }
              }}
              className="absolute top-0 bottom-0 -left-1.5 w-3 cursor-col-resize z-30 flex items-center justify-center group focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
            >
              <div
                className={cn(
                  'w-0.5 h-full transition-colors duration-150 group-hover:bg-primary',
                  isDragging && 'bg-primary',
                )}
              />
            </div>

            {inspectorBody}
          </aside>

          <InspectorRail
            activeSection={activeSection}
            onSelectSection={handleSelectRailSection}
            isInspectorOpen={isInspectorOpen}
            onToggleInspector={toggleInspector}
            mode={railMode}
          />
        </div>
      )}
    </>
  );
}
