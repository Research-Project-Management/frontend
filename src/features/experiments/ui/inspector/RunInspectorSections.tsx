'use client';

import React, { useState } from 'react';
import { Search } from 'lucide-react';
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
import { RunTagsField } from './RunTagsField';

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
  const [addingMetricRunId, setAddingMetricRunId] = useState<string | null>(null);
  const [addingParamRunId, setAddingParamRunId] = useState<string | null>(null);
  const [addingArtifactRunId, setAddingArtifactRunId] = useState<string | null>(null);
  const [addingDiagRunId, setAddingDiagRunId] = useState<string | null>(null);
  const [addingLogRunId, setAddingLogRunId] = useState<string | null>(null);
  const [addingTagRunId, setAddingTagRunId] = useState<string | null>(null);
  const [showLogFilterRunId, setShowLogFilterRunId] = useState<string | null>(null);
  const [logFilter, setLogFilter] = useState<ListLogsParams>({});

  const hasActiveLogFilter = Boolean(logFilter.level || logFilter.search);
  const isLogFilterOpen = showLogFilterRunId === run.id || hasActiveLogFilter;

  const { updateRun, restoreRuns, cloneRun } = useRunMutationsCoordinator(spaceId);
  const {
    metricPoints,
    isLoadingMetrics,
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
          id="tags"
          title="Tags"
          isExpanded={expanded.tags}
          onToggle={() => onToggleSection('tags')}
          onAdd={
            editableRun
              ? () => {
                  onExpandSection('tags');
                  setAddingTagRunId((prev) => (expanded.tags && prev === run.id ? null : run.id));
                }
              : undefined
          }
          addLabel="Add tag"
        >
          <RunTagsField
            key={`${run.id}:tags`}
            tags={run.tags ?? []}
            editable={editableRun}
            isAdding={addingTagRunId === run.id}
            onAddingChange={(open) => setAddingTagRunId(open ? run.id : null)}
            onChangeTags={(tags) => updateRun({ runId: run.id, body: { tags } })}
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
          onAdd={
            editableRun
              ? () => {
                  onExpandSection('params');
                  setAddingParamRunId((prev) => (expanded.params && prev === run.id ? null : run.id));
                }
              : undefined
          }
          addLabel="Add parameter"
        >
          <ParamsSection
            key={`${run.id}:params`}
            hyperparameters={run.hyperparameters}
            editedParamKeys={provenance.editedParamKeys}
            editable={editableRun}
            isAdding={addingParamRunId === run.id}
            onAddingChange={(open) => setAddingParamRunId(open ? run.id : null)}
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
          onAdd={
            editableRun
              ? () => {
                  onExpandSection('metrics');
                  setAddingMetricRunId((prev) => (expanded.metrics && prev === run.id ? null : run.id));
                }
              : undefined
          }
          addLabel="Add metric"
        >
          <MetricsSection
            key={`${run.id}:metrics`}
            summaryMetrics={run.summaryMetrics}
            editedMetricKeys={provenance.editedMetricKeys}
            metricPoints={metricPoints}
            isLoadingSeries={isLoadingMetrics}
            editable={editableRun}
            isAdding={addingMetricRunId === run.id}
            onAddingChange={(open) => setAddingMetricRunId(open ? run.id : null)}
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
          />
        </InspectorSection>

        <InspectorSection
          id="diagnostics"
          title="Diagnostics"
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
          actionSlot={
            logs.length > 0 || hasActiveLogFilter ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onExpandSection('logs');
                      if (isLogFilterOpen) {
                        setShowLogFilterRunId(null);
                        if (hasActiveLogFilter) setLogFilter({});
                      } else {
                        setShowLogFilterRunId(run.id);
                      }
                    }}
                    aria-label={isLogFilterOpen ? 'Hide log filters' : 'Filter console logs'}
                    aria-pressed={isLogFilterOpen}
                    className={`relative size-5 rounded flex items-center justify-center cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden ${
                      isLogFilterOpen
                        ? 'bg-muted text-foreground'
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                    }`}
                  >
                    <Search className="size-3.5 shrink-0" strokeWidth={1.5} />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  {isLogFilterOpen ? 'Hide log filters' : 'Filter console logs'}
                </TooltipContent>
              </Tooltip>
            ) : undefined
          }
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
            showFilter={isLogFilterOpen}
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
