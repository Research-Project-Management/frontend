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
import { RunArtifactModal } from './RunArtifactModal';
import { RunLogModal } from './RunLogModal';
import { RunTagsField } from './RunTagsField';
import { RunInspectorEditModal, type EditorKind } from './RunInspectorEditModal';
import { Button } from '@/shared/components/ui/button';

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
  const [addingArtifactRunId, setAddingArtifactRunId] = useState<string | null>(null);
  const [addingDiagRunId, setAddingDiagRunId] = useState<string | null>(null);
  const [addingLogRunId, setAddingLogRunId] = useState<string | null>(null);
  const [editorKind, setEditorKind] = useState<EditorKind | null>(null);
  const [showLogFilterRunId, setShowLogFilterRunId] = useState<string | null>(null);
  const [logFilter, setLogFilter] = useState<ListLogsParams>({});

  const hasActiveLogFilter = Boolean(logFilter.level || logFilter.search);
  const isLogFilterOpen = showLogFilterRunId === run.id || hasActiveLogFilter;

  const { updateRun, restoreRuns } = useRunMutationsCoordinator(spaceId);
  const {
    metricPoints,
    isLoadingMetrics,
    logs,
    isLoadingLogs,
    appendLogEntry,
    isAppendingLog,
  } = useRunInspectorCoordinator(spaceId, run.id, {
    fetchMetrics: isInspectorOpen && expanded.metrics,
    fetchLogs: isInspectorOpen && expanded.logs,
    fetchEvaluations: isInspectorOpen && expanded.diagnostics,
    isLive: run.status === 'running',
    logParams: hasActiveLogFilter ? logFilter : undefined,
  });

  const canManageRun = canEdit && !run.deletedAt;
  const editableRun = canManageRun && !run.isFrozen;
  const provenance = extractManualEditProvenance(run.systemMetadata);

  return (
    <>
      <InspectorHeader
        key={run.id}
        run={run}
        canEdit={canEdit}
        onRename={(name) => updateRun({ runId: run.id, body: { name } })}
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
            key={run.id}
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
          id="metrics"
          title="Metrics"
          isExpanded={expanded.metrics}
          onToggle={() => onToggleSection('metrics')}
          onAdd={
            editableRun
              ? () => {
                  onExpandSection('metrics');
                  setEditorKind('metrics');
                }
              : undefined
          }
          onEdit={editableRun ? () => setEditorKind('metrics') : undefined}
          editLabel="Edit"
          addLabel="Add metric"
        >
          <MetricsSection
            key={`${run.id}:metrics`}
            summaryMetrics={run.summaryMetrics}
            editedMetricKeys={provenance.editedMetricKeys}
            metricPoints={metricPoints}
            isLoadingSeries={isLoadingMetrics}
            editable={false}
            isAdding={false}
            onSaveSummaryMetrics={(summaryMetrics) =>
              updateRun({
                runId: run.id,
                body: {
                  summaryMetrics,
                  systemMetadata: buildUpdatedManualEditMetadata(
                    run.systemMetadata,
                    'metrics',
                    run.summaryMetrics,
                    summaryMetrics,
                  ),
                },
              })
            }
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
                  setEditorKind('params');
                }
              : undefined
          }
          onEdit={editableRun ? () => setEditorKind('params') : undefined}
          editLabel="Edit"
          addLabel="Add parameter"
        >
          <ParamsSection
            key={`${run.id}:params`}
            hyperparameters={run.hyperparameters}
            editedParamKeys={provenance.editedParamKeys}
            editable={false}
            isAdding={false}
            onSaveHyperparameters={(hyperparameters) =>
              updateRun({
                runId: run.id,
                body: {
                  hyperparameters,
                  systemMetadata: buildUpdatedManualEditMetadata(
                    run.systemMetadata,
                    'params',
                    run.hyperparameters,
                    hyperparameters,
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
            enabled={isInspectorOpen && expanded.diagnostics}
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
                  <Button variant="ghost"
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
                    className={`h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-0 relative size-5 rounded flex items-center justify-center cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden ${
                      isLogFilterOpen
                        ? 'bg-muted text-foreground'
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                    }`}
                  >
                    <Search className="size-3.5 shrink-0" strokeWidth={1.5} />
                  </Button>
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
            onAppendLogEntry={(entry) => appendLogEntry([entry])}
            isAppendingLog={isAppendingLog}
          />
        </InspectorSection>

        <InspectorSection
          id="notes"
          title="Notes"
          isExpanded={expanded.notes}
          onToggle={() => onToggleSection('notes')}
          onEdit={editableRun ? () => setEditorKind('notes') : undefined}
          editLabel="Edit"
        >
          <NotesSection
            key={run.id}
            notes={run.notes}
            canEdit={false}
            onSaveNotes={(notes) => updateRun({ runId: run.id, body: { notes } })}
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
                  setEditorKind('tags');
                }
              : undefined
          }
          onEdit={editableRun ? () => setEditorKind('tags') : undefined}
          editLabel="Edit"
          addLabel="Add tag"
        >
          <RunTagsField
            key={`${run.id}:tags`}
            tags={run.tags ?? []}
            editable={false}
            isAdding={false}
            onChangeTags={(tags) => updateRun({ runId: run.id, body: { tags } })}
          />
        </InspectorSection>
      </div>
      <RunInspectorEditModal
        key={`${run.id}:${editorKind ?? 'closed'}`}
        kind={editorKind}
        metrics={run.summaryMetrics}
        params={run.hyperparameters}
        tags={run.tags ?? []}
        notes={run.notes}
        onOpenChange={(open) => setEditorKind(open ? editorKind : null)}
        onSaveMetrics={(summaryMetrics) => {
          updateRun({
            runId: run.id,
            body: {
              summaryMetrics,
              systemMetadata: buildUpdatedManualEditMetadata(
                run.systemMetadata,
                'metrics',
                run.summaryMetrics,
                summaryMetrics,
              ),
            },
          });
        }}
        onSaveParams={(hyperparameters) => {
          updateRun({
            runId: run.id,
            body: {
              hyperparameters,
              systemMetadata: buildUpdatedManualEditMetadata(
                run.systemMetadata,
                'params',
                run.hyperparameters,
                hyperparameters,
              ),
            },
          });
        }}
        onSaveTags={(tags) => updateRun({ runId: run.id, body: { tags } })}
        onSaveNotes={(notes) => updateRun({ runId: run.id, body: { notes } })}
      />
      <RunArtifactModal
        spaceId={spaceId}
        runId={run.id}
        open={addingArtifactRunId === run.id}
        onOpenChange={(open) => setAddingArtifactRunId(open ? run.id : null)}
      />
      <RunLogModal
        open={addingLogRunId === run.id}
        onOpenChange={(open) => setAddingLogRunId(open ? run.id : null)}
        onSubmit={(entry) => appendLogEntry([entry])}
        isSubmitting={isAppendingLog}
      />
    </>
  );
}
