'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import {
  MEDIA_QUERY_TABLET,
  subscribeMediaQuery,
  useIsTablet,
} from '@/shared/hooks/use-media-query';
import { usePanelResize } from '@/shared/hooks/use-panel-resize';
import { cn } from '@/shared/lib/utils';
import {
  useRunInspectorCoordinator,
  useRunMutationsCoordinator,
} from '../../core/coordinator/run.coordinator';
import { useExperimentsUIStore } from '../../core/store/ui.store';
import { useProtocolsCoordinator } from '../../subsystems/reproducibility/core/repro.coordinator';
import { useSweepsCoordinator } from '../../subsystems/sweeps/core/sweep.coordinator';
import type { InspectorSectionId } from '../../types/common.types';
import type { ExperimentItem } from '../../types/group.types';
import type { ExperimentRunItem, ListLogsParams } from '../../types/run.types';
import { GroupInspectorPanel } from './GroupInspectorPanel';
import { InspectorHeader } from './InspectorHeader';
import { InspectorRail } from './InspectorRail';
import { InspectorSection } from './InspectorSection';
import { LogsSection } from './LogsSection';
import { MetricsSection } from './MetricsSection';
import { NotesSection } from './NotesSection';
import { OverviewSection } from './OverviewSection';
import { ParamsSection } from './ParamsSection';
import { RunArtifactsSection } from './RunArtifactsSection';

interface RunInspectorProps {
  spaceId: string | null;
  isProject?: boolean;
  run: ExperimentRunItem | null;
  activeGroup?: ExperimentItem | null;
  canEdit: boolean;
}

export function RunInspector(props: RunInspectorProps) {
  const isInspectorOpen = useExperimentsUIStore((s) => s.isInspectorOpen);
  const setInspectorOpen = useExperimentsUIStore((s) => s.setInspectorOpen);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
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

  return isInspectorOpen ? <RunInspectorContent {...props} /> : null;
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
  const toggleInspector = useExperimentsUIStore((s) => s.toggleInspector);
  const width = useExperimentsUIStore((s) => s.inspectorWidth);
  const setInspectorWidth = useExperimentsUIStore((s) => s.setInspectorWidth);
  const activeSection = useExperimentsUIStore((s) => s.activeInspectorSection);
  const setActiveSection = useExperimentsUIStore((s) => s.setActiveInspectorSection);

  const [isMounted, setIsMounted] = useState(false);
  const isTablet = useIsTablet();
  const scrollRef = useRef<HTMLDivElement>(null);

  const [expanded, setExpanded] = useState<Record<InspectorSectionId, boolean>>({
    overview: true,
    metrics: true,
    params: true,
    artifacts: true,
    logs: false,
    notes: true,
  });
  const [loggingStepRunId, setLoggingStepRunId] = useState<string | null>(null);
  const [editingParamsRunId, setEditingParamsRunId] = useState<string | null>(null);
  const [addingArtifactRunId, setAddingArtifactRunId] = useState<string | null>(null);
  const [logFilter, setLogFilter] = useState<ListLogsParams>({});

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const { isDragging, handleMouseDown } = usePanelResize({
    width,
    setWidth: setInspectorWidth,
    direction: 'left',
    minWidth: 260,
    maxWidth: 640,
  });

  const { updateRun, restoreRuns, cloneRun } = useRunMutationsCoordinator(spaceId);
  const { allSweeps } = useSweepsCoordinator(spaceId, null);
  const { allProtocols } = useProtocolsCoordinator(spaceId);
  const {
    metricPoints,
    isLoadingMetrics,
    appendMetricPoint,
    isAppendingMetric,
    logs,
    isLoadingLogs,
  } = useRunInspectorCoordinator(spaceId, run?.id ?? null, {
    fetchMetrics: Boolean(isInspectorOpen && run && expanded.metrics),
    fetchLogs: Boolean(isInspectorOpen && run && expanded.logs),
    isLive: run?.status === 'running',
    logParams: logFilter,
  });

  const toggleSection = (section: InspectorSectionId) => {
    setExpanded((prev) => ({ ...prev, [section]: !prev[section] }));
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

  const editableRun = Boolean(run && canEdit && !run.deletedAt);

  const inspectorBody = run ? (
    <>
      <InspectorHeader
        key={`${run.id}:${run.name}`}
        run={run}
        canEdit={canEdit}
        onRename={(name) => updateRun({ runId: run.id, body: { name } })}
        onToggleStar={
          editableRun
            ? () => updateRun({ runId: run.id, body: { isStarred: !run.isStarred } })
            : undefined
        }
        onClone={editableRun ? () => void cloneRun(run.id) : undefined}
        onRestore={run.deletedAt ? () => void restoreRuns([run.id]) : undefined}
        onClose={() => setInspectorOpen(false)}
      />

      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden pb-16 bg-background scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      >
        <InspectorSection
          id="overview"
          title="Overview"
          isExpanded={expanded.overview}
          onToggle={() => toggleSection('overview')}
        >
          <OverviewSection
            key={`${run.id}:${run.device ?? ''}:${run.gitBranch ?? ''}:${run.gitCommit ?? ''}`}
            spaceId={spaceId}
            isProject={isProject}
            run={run}
            sweeps={allSweeps}
            protocols={allProtocols}
            canEdit={canEdit}
            onPatchRun={(patch) => updateRun({ runId: run.id, body: patch })}
          />
        </InspectorSection>

        <InspectorSection
          id="metrics"
          title="Metrics"
          isExpanded={expanded.metrics}
          onToggle={() => toggleSection('metrics')}
          onAdd={
            editableRun
              ? () => {
                  setExpanded((prev) => ({ ...prev, metrics: true }));
                  setLoggingStepRunId((prev) => (prev === run.id ? null : run.id));
                }
              : undefined
          }
          addLabel="Log step metric"
        >
          <MetricsSection
            key={`${run.id}:metrics`}
            summaryMetrics={run.summaryMetrics}
            metricPoints={metricPoints}
            isLoadingSeries={isLoadingMetrics}
            editable={editableRun}
            isLoggingStep={loggingStepRunId === run.id}
            onLoggingStepChange={(open) => setLoggingStepRunId(open ? run.id : null)}
            onSaveSummaryMetrics={(summaryMetrics) =>
              updateRun({ runId: run.id, body: { summaryMetrics } })
            }
            onAppendMetricPoint={(pt) => appendMetricPoint([pt])}
            isAppendingPoint={isAppendingMetric}
          />
        </InspectorSection>

        <InspectorSection
          id="params"
          title="Hyperparameters"
          isExpanded={expanded.params}
          onToggle={() => toggleSection('params')}
          onAdd={
            editableRun
              ? () => {
                  setExpanded((prev) => ({ ...prev, params: true }));
                  setEditingParamsRunId((prev) => (prev === run.id ? null : run.id));
                }
              : undefined
          }
          addLabel="Edit hyperparameters"
        >
          <ParamsSection
            key={`${run.id}:params`}
            hyperparameters={run.hyperparameters}
            editable={editableRun}
            isEditing={editingParamsRunId === run.id}
            onEditingChange={(open) => setEditingParamsRunId(open ? run.id : null)}
            onSaveHyperparameters={(hyperparameters) =>
              updateRun({ runId: run.id, body: { hyperparameters } })
            }
          />
        </InspectorSection>

        <InspectorSection
          id="artifacts"
          title="Artifacts"
          isExpanded={expanded.artifacts}
          onToggle={() => toggleSection('artifacts')}
          onAdd={
            editableRun
              ? () => {
                  setExpanded((prev) => ({ ...prev, artifacts: true }));
                  setAddingArtifactRunId((prev) => (prev === run.id ? null : run.id));
                }
              : undefined
          }
          addLabel="Link artifact"
        >
          <RunArtifactsSection
            spaceId={spaceId}
            run={run}
            editable={editableRun}
            isAdding={addingArtifactRunId === run.id}
            onAddingChange={(open) => setAddingArtifactRunId(open ? run.id : null)}
          />
        </InspectorSection>

        <InspectorSection
          id="logs"
          title="Console Logs"
          isExpanded={expanded.logs}
          onToggle={() => toggleSection('logs')}
        >
          <LogsSection
            logs={logs}
            isLoading={isLoadingLogs}
            isLive={run.status === 'running'}
            logFilter={logFilter}
            onLogFilterChange={setLogFilter}
          />
        </InspectorSection>

        <InspectorSection
          id="notes"
          title="Notes"
          isExpanded={expanded.notes}
          onToggle={() => toggleSection('notes')}
        >
          <NotesSection
            key={`${run.id}:${run.notes ?? ''}`}
            notes={run.notes}
            canEdit={canEdit && !run.deletedAt}
            onSaveNotes={(notes) => updateRun({ runId: run.id, body: { notes } })}
          />
        </InspectorSection>
      </div>
    </>
  ) : activeGroup ? (
    <GroupInspectorPanel
      key={`${activeGroup.id}:${activeGroup.name}`}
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
          <button
            type="button"
            onClick={() => setInspectorOpen(false)}
            aria-label="Close inspector"
            className="relative size-7 flex items-center justify-center rounded-md hover:bg-muted text-foreground cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden"
          >
            <X className="size-4 shrink-0" strokeWidth={1.5} />
          </button>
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

  const mobileDrawer =
    isTablet && isInspectorOpen && isMounted && typeof document !== 'undefined'
      ? createPortal(
          <div className="lg:hidden">
            <div
              onClick={() => setInspectorOpen(false)}
              className="fixed inset-0 bg-black/40 backdrop-blur-[2px] z-40"
              aria-hidden="true"
            />
            <aside
              aria-label="Run Inspector"
              className="fixed inset-y-0 right-0 z-50 w-[calc(100vw-24px)] max-w-md h-full border-l border-border bg-background flex flex-row shadow-raised-200"
            >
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
            </aside>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      {mobileDrawer}
      {!isTablet && (
        <div className="hidden lg:flex h-full min-h-full self-stretch shrink-0 select-none">
          {isInspectorOpen && (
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
          )}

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
