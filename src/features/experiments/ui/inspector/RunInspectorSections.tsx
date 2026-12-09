'use client';

import React, { useState } from 'react';
import { MoreHorizontal, Pencil, Plus } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import {
  useRunInspectorCoordinator,
  useRunMutationsCoordinator,
} from '../../core/coordinator/run.coordinator';
import {
  buildUpdatedManualEditMetadata,
  extractManualEditProvenance,
} from '../../core/view-models/run.vm';
import type { InspectorSectionId } from '../../types/common.types';
import type { ProtocolItem } from '../../subsystems/reproducibility/types/repro.types';
import type { SweepItem } from '../../subsystems/sweeps/types/sweep.types';
import type { ExperimentRunItem, ListLogsParams } from '../../types/run.types';
import { DiagnosticsSection } from './DiagnosticsSection';
import { InspectorHeader } from './InspectorHeader';
import { InspectorSection } from './InspectorSection';
import { LogsSection } from './LogsSection';
import { MetricsSection } from './MetricsSection';
import { NotesSection } from './NotesSection';
import { OverviewSection } from './OverviewSection';
import { ParamsSection } from './ParamsSection';
import { RunArtifactsSection } from './RunArtifactsSection';

interface RunInspectorSectionsProps {
  spaceId: string | null;
  isProject: boolean;
  hideGroup: boolean;
  run: ExperimentRunItem;
  sweeps: SweepItem[];
  protocols: ProtocolItem[];
  canEdit: boolean;
  isInspectorOpen: boolean;
  expanded: Record<InspectorSectionId, boolean>;
  onToggleSection: (section: InspectorSectionId) => void;
  onExpandSection: (section: InspectorSectionId) => void;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  onClose: () => void;
}

export function RunInspectorSections({
  spaceId,
  isProject,
  hideGroup,
  run,
  sweeps,
  protocols,
  canEdit,
  isInspectorOpen,
  expanded,
  onToggleSection,
  onExpandSection,
  scrollRef,
  onClose,
}: RunInspectorSectionsProps) {
  const [loggingStepRunId, setLoggingStepRunId] = useState<string | null>(null);
  const [editingMetricsRunId, setEditingMetricsRunId] = useState<string | null>(null);
  const [editingParamsRunId, setEditingParamsRunId] = useState<string | null>(null);
  const [addingArtifactRunId, setAddingArtifactRunId] = useState<string | null>(null);
  const [addingDiagRunId, setAddingDiagRunId] = useState<string | null>(null);
  const [addingLogRunId, setAddingLogRunId] = useState<string | null>(null);
  const [logFilter, setLogFilter] = useState<ListLogsParams>({});

  const { updateRun, restoreRuns, cloneRun } = useRunMutationsCoordinator(spaceId);
  const {
    metricPoints,
    isLoadingMetrics,
    appendMetricPoint,
    isAppendingMetric,
    logs,
    isLoadingLogs,
    appendLogEntry,
    isAppendingLog,
  } = useRunInspectorCoordinator(spaceId, run.id, {
    fetchMetrics: Boolean(isInspectorOpen && expanded.metrics),
    fetchLogs: Boolean(isInspectorOpen && expanded.logs),
    fetchEvaluations: Boolean(isInspectorOpen && expanded.diagnostics),
    isLive: run.status === 'running',
    logParams: logFilter,
  });

  const canManageRun = Boolean(canEdit && !run.deletedAt);
  const editableRun = Boolean(canManageRun && !run.isFrozen);
  const provenance = extractManualEditProvenance(run.systemMetadata);

  return (
    <>
      <InspectorHeader
        key={`${run.id}:${run.name}`}
        spaceId={spaceId}
        run={run}
        canEdit={canEdit}
        onRename={(name) => updateRun({ runId: run.id, body: { name } })}
        onToggleStar={
          canManageRun
            ? () => updateRun({ runId: run.id, body: { isStarred: !run.isStarred } })
            : undefined
        }
        onClone={canManageRun ? () => void cloneRun(run.id) : undefined}
        onRestore={run.deletedAt ? () => void restoreRuns([run.id]) : undefined}
        onClose={onClose}
      />

      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden pb-16 bg-background scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      >
        <InspectorSection
          id="overview"
          title="Overview"
          isExpanded={expanded.overview}
          onToggle={() => onToggleSection('overview')}
        >
          <OverviewSection
            key={`${run.id}:${run.device ?? ''}:${run.gitBranch ?? ''}:${run.gitCommit ?? ''}`}
            spaceId={spaceId}
            isProject={isProject}
            hideGroup={hideGroup}
            run={run}
            sweeps={sweeps}
            protocols={protocols}
            canEdit={canEdit}
            onPatchRun={(patch) => updateRun({ runId: run.id, body: patch })}
          />
        </InspectorSection>

        <InspectorSection
          id="notes"
          title="Notes"
          isExpanded={expanded.notes}
          onToggle={() => onToggleSection('notes')}
        >
          <NotesSection
            key={`${run.id}:${run.notes ?? ''}`}
            notes={run.notes}
            canEdit={editableRun}
            onSaveNotes={(notes) => updateRun({ runId: run.id, body: { notes } })}
          />
        </InspectorSection>

        <InspectorSection
          id="params"
          title="Hyperparameters"
          isExpanded={expanded.params}
          onToggle={() => onToggleSection('params')}
          actionSlot={
            editableRun ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onExpandSection('params');
                      setEditingParamsRunId((prev) => (prev === run.id ? null : run.id));
                    }}
                    aria-label="Edit hyperparameters"
                    className="relative size-6 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden"
                  >
                    <Pencil className="size-3 shrink-0" strokeWidth={1.5} />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  Edit hyperparameters...
                </TooltipContent>
              </Tooltip>
            ) : undefined
          }
        >
          <ParamsSection
            key={`${run.id}:params`}
            hyperparameters={run.hyperparameters}
            editedParamKeys={provenance.editedParamKeys}
            editable={editableRun}
            isEditing={editingParamsRunId === run.id}
            onEditingChange={(open) => setEditingParamsRunId(open ? run.id : null)}
            onSaveHyperparameters={(hyperparameters) =>
              updateRun({
                runId: run.id,
                body: {
                  hyperparameters,
                  systemMetadata: buildUpdatedManualEditMetadata(
                    run.systemMetadata,
                    'params',
                    run.hyperparameters as Record<string, unknown> | undefined,
                    hyperparameters,
                  ),
                },
              })
            }
          />
        </InspectorSection>

        <InspectorSection
          id="metrics"
          title="Metrics"
          isExpanded={expanded.metrics}
          onToggle={() => onToggleSection('metrics')}
          actionSlot={
            editableRun ? (
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="Metrics actions"
                    onClick={(e) => e.stopPropagation()}
                    className="relative size-6 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden"
                  >
                    <MoreHorizontal className="size-3.5 shrink-0" strokeWidth={1.5} />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  sideOffset={4}
                  onCloseAutoFocus={(e) => e.preventDefault()}
                  className="min-w-[11rem] p-1.5 rounded-md border border-border bg-popover text-popover-foreground shadow-raised-200 select-none space-y-0.5"
                >
                  <DropdownMenuItem
                    onClick={() => {
                      onExpandSection('metrics');
                      setEditingMetricsRunId(run.id);
                    }}
                    className="h-8 gap-2 px-2.5 text-12 font-normal rounded-md cursor-pointer text-foreground hover:bg-muted focus:bg-muted outline-none"
                  >
                    <Pencil className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                    <span>Edit summary...</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      onExpandSection('metrics');
                      setLoggingStepRunId((prev) => (prev === run.id ? null : run.id));
                    }}
                    className="h-8 gap-2 px-2.5 text-12 font-normal rounded-md cursor-pointer text-foreground hover:bg-muted focus:bg-muted outline-none"
                  >
                    <Plus className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                    <span>Log step metric...</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : undefined
          }
        >
          <MetricsSection
            key={`${run.id}:metrics`}
            summaryMetrics={run.summaryMetrics}
            editedMetricKeys={provenance.editedMetricKeys}
            metricPoints={metricPoints}
            isLoadingSeries={isLoadingMetrics}
            editable={editableRun}
            isEditingSummary={editingMetricsRunId === run.id}
            onEditingSummaryChange={(open) => setEditingMetricsRunId(open ? run.id : null)}
            isLoggingStep={loggingStepRunId === run.id}
            onLoggingStepChange={(open) => setLoggingStepRunId(open ? run.id : null)}
            onSaveSummaryMetrics={(summaryMetrics) =>
              updateRun({
                runId: run.id,
                body: {
                  summaryMetrics,
                  systemMetadata: buildUpdatedManualEditMetadata(
                    run.systemMetadata,
                    'metrics',
                    run.summaryMetrics as Record<string, unknown> | undefined,
                    summaryMetrics,
                  ),
                },
              })
            }
            onAppendMetricPoint={(pt) => appendMetricPoint([pt])}
            isAppendingPoint={isAppendingMetric}
          />
        </InspectorSection>

        <InspectorSection
          id="diagnostics"
          title="Diagnostics & Media"
          isExpanded={expanded.diagnostics}
          onToggle={() => onToggleSection('diagnostics')}
          onAdd={
            editableRun
              ? () => {
                  onExpandSection('diagnostics');
                  setAddingDiagRunId((prev) => (prev === run.id ? null : run.id));
                }
              : undefined
          }
          addLabel="Log evaluation"
        >
          <DiagnosticsSection
            spaceId={spaceId}
            run={run}
            enabled={Boolean(isInspectorOpen && expanded.diagnostics)}
            isAdding={addingDiagRunId === run.id}
            onAddingChange={(open) => setAddingDiagRunId(open ? run.id : null)}
          />
        </InspectorSection>

        <InspectorSection
          id="artifacts"
          title="Artifacts"
          isExpanded={expanded.artifacts}
          onToggle={() => onToggleSection('artifacts')}
          onAdd={
            editableRun
              ? () => {
                  onExpandSection('artifacts');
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
          onToggle={() => onToggleSection('logs')}
          onAdd={
            editableRun
              ? () => {
                  onExpandSection('logs');
                  setAddingLogRunId((prev) => (prev === run.id ? null : run.id));
                }
              : undefined
          }
          addLabel="Append console log"
        >
          <LogsSection
            logs={logs}
            isLoading={isLoadingLogs}
            isLive={run.status === 'running'}
            logFilter={logFilter}
            onLogFilterChange={setLogFilter}
            isAddingLog={addingLogRunId === run.id}
            onAddingLogChange={(open) => setAddingLogRunId(open ? run.id : null)}
            onAppendLogEntry={(entry) => appendLogEntry([entry])}
            isAppendingLog={isAppendingLog}
          />
        </InspectorSection>
      </div>
    </>
  );
}
