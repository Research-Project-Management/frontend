'use client';

import React, { useState, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import { WorkspaceRowListSkeleton } from '@/shared/components/layout/WorkspaceSkeleton';
import { ErrorBoundary } from '@/shared/components/ui/error-boundary';
import { useExperimentGroupsCoordinator } from '../../core/coordinator/group.coordinator';
import {
  downloadRunsAsCsv,
  useRunMutationsCoordinator,
  useRunsCatalogCoordinator,
} from '../../core/coordinator/run.coordinator';
import { useExperimentsWorkspaceCoordinator } from '../../core/coordinator/workspace.coordinator';
import { useExperimentsUIStore } from '../../core/store/ui.store';
import { getViewHeaderMeta } from '../../core/view-models/group.vm';
import type {
  ArtifactKind,
  ArtifactStage,
} from '../../subsystems/artifacts/types/artifact.types';
import { ArtifactFilterPopover } from '../../subsystems/artifacts/ui/ArtifactFilterPopover';
import { CompareToolbarControls } from '../../subsystems/comparison/ui/CompareToolbarControls';
import { SpaceAuditLogPopover } from '../../subsystems/reproducibility/ui/SpaceAuditLogPopover';
import type { SweepMethod } from '../../subsystems/sweeps/types/sweep.types';
import { SweepFilterPopover } from '../../subsystems/sweeps/ui/SweepFilterPopover';
import { TokenQuickstartPopover } from '../../subsystems/telemetry/ui/TokenQuickstartPopover';
import { RunInspector } from '../inspector/RunInspector';
import { RunTable } from '../runs/RunTable';
import { ExperimentsSidebar } from '../sidebar/ExperimentsSidebar';
import { ExperimentsTopbar } from '../topbar/ExperimentsTopbar';

const CompareView = dynamic(
  () => import('../../subsystems/comparison/ui/CompareView').then((m) => m.CompareView),
  { ssr: false },
);
const SweepView = dynamic(
  () => import('../../subsystems/sweeps/ui/SweepView').then((m) => m.SweepView),
  { ssr: false },
);
const ArtifactView = dynamic(
  () => import('../../subsystems/artifacts/ui/ArtifactView').then((m) => m.ArtifactView),
  { ssr: false },
);
const ProtocolView = dynamic(
  () =>
    import('../../subsystems/reproducibility/ui/ProtocolView').then((m) => m.ProtocolView),
  { ssr: false },
);
const CapsuleView = dynamic(
  () =>
    import('../../subsystems/reproducibility/ui/CapsuleView').then((m) => m.CapsuleView),
  { ssr: false },
);
const TokenView = dynamic(
  () => import('../../subsystems/telemetry/ui/TokenView').then((m) => m.TokenView),
  { ssr: false },
);
const ModalHost = dynamic(
  () => import('../modals/ModalHost').then((m) => m.ModalHost),
  { ssr: false },
);

export interface ExperimentsPageProps {
  projectId?: string;
}

const emptySubscribe = () => () => {};
const useIsHydrated = () =>
  useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

export function ExperimentsPage({ projectId }: ExperimentsPageProps) {
  const isHydrated = useIsHydrated();
  const space = useExperimentsWorkspaceCoordinator(projectId);
  const activeView = useExperimentsUIStore((s) => s.activeView);
  const searchQuery = useExperimentsUIStore((s) => s.searchQuery);
  const hasModalOpen = useExperimentsUIStore((s) => Boolean(s.activeModal));

  const [compareDiffsOnly, setCompareDiffsOnly] = useState(false);
  const [sweepMethod, setSweepMethod] = useState<SweepMethod | null>(null);
  const [artifactKind, setArtifactKind] = useState<ArtifactKind | null>(null);
  const [artifactStage, setArtifactStage] = useState<ArtifactStage | null>(null);

  const { groups, deletedGroups, activeGroup } = useExperimentGroupsCoordinator(space.spaceId);
  const catalog = useRunsCatalogCoordinator(space.spaceId);
  const { emptyTrash, isEmptyingTrash } = useRunMutationsCoordinator(space.spaceId);

  if (!isHydrated || (space.isLoading && !space.spaceId)) {
    return <WorkspaceRowListSkeleton rows={10} variant="work-items" />;
  }

  const meta = getViewHeaderMeta(activeView, activeGroup);
  const hasActiveRunFilters =
    Boolean(searchQuery.trim()) || catalog.activeFilterCount > 0;

  const toolbarSlot =
    activeView === 'compare-runs' ? (
      <CompareToolbarControls
        diffsOnly={compareDiffsOnly}
        onDiffsOnlyChange={setCompareDiffsOnly}
      />
    ) : activeView === 'sweeps' ? (
      <SweepFilterPopover method={sweepMethod} onMethodChange={setSweepMethod} />
    ) : activeView === 'artifacts' ? (
      <ArtifactFilterPopover
        kind={artifactKind}
        stage={artifactStage}
        onKindChange={setArtifactKind}
        onStageChange={setArtifactStage}
      />
    ) : activeView === 'capsules' ? (
      <SpaceAuditLogPopover spaceId={space.spaceId} />
    ) : activeView === 'tokens' ? (
      <TokenQuickstartPopover spaceId={space.spaceId} groups={groups} />
    ) : undefined;

  return (
    <div className="flex h-full min-h-0 w-full bg-background relative select-none">
      <ExperimentsSidebar
        spaceName={space.spaceName}
        groups={groups}
        canEdit={space.canEdit}
      />

      <div className="flex flex-1 flex-col min-w-0 min-h-0 overflow-hidden">
        <ExperimentsTopbar
          spaceName={space.spaceName}
          groups={groups}
          activeGroup={activeGroup}
          availableDevices={catalog.availableDevices}
          availableTags={catalog.availableTags}
          availableMetricKeys={catalog.availableMetricKeys}
          availableParamKeys={catalog.availableParamKeys}
          hasActiveFilters={catalog.activeFilterCount > 0}
          canEdit={space.canEdit}
          onExportCsv={
            catalog.visibleRuns.length > 0
              ? () => downloadRunsAsCsv(catalog.visibleRuns)
              : undefined
          }
          hasTrashItems={catalog.counts.trash + deletedGroups.length > 0}
          isEmptyingTrash={isEmptyingTrash}
          onEmptyTrash={emptyTrash}
          toolbarSlot={toolbarSlot}
        />

        <main className="flex-1 min-h-0 overflow-hidden relative">
          <ErrorBoundary variant="section" featureName="Experiments Surface">
            {meta.isRunsCatalog && (
              <RunTable
                spaceId={space.spaceId}
                runs={catalog.visibleRuns}
                allKnownRuns={catalog.knownRuns}
                deletedGroups={deletedGroups}
                totalRuns={catalog.totalRuns}
                pageIndex={catalog.pageIndex}
                pageSize={catalog.pageSize}
                onPageIndexChange={catalog.setPageIndex}
                onPageSizeChange={catalog.setPageSize}
                metricColumns={catalog.metricColumns}
                isLoading={catalog.isLoading}
                isError={catalog.isError}
                error={catalog.error}
                isTrashView={catalog.isTrashView}
                canEdit={space.canEdit}
                hasActiveFilters={hasActiveRunFilters}
              />
            )}

            {activeView === 'compare-runs' && (
              <CompareView
                spaceId={space.spaceId}
                isProject={space.isProject}
                availableRuns={catalog.knownRuns}
                diffsOnly={compareDiffsOnly}
              />
            )}

            {activeView === 'sweeps' && (
              <SweepView
                spaceId={space.spaceId}
                groups={groups}
                method={sweepMethod}
                canEdit={space.canEdit}
              />
            )}

            {activeView === 'artifacts' && (
              <ArtifactView
                spaceId={space.spaceId}
                canEdit={space.canEdit}
                kind={artifactKind}
                stage={artifactStage}
              />
            )}

            {activeView === 'protocols' && (
              <ProtocolView spaceId={space.spaceId} canEdit={space.canEdit} />
            )}

            {activeView === 'capsules' && (
              <CapsuleView
                spaceId={space.spaceId}
                runs={catalog.knownRuns}
                canEdit={space.canEdit}
              />
            )}

            {activeView === 'tokens' && (
              <TokenView spaceId={space.spaceId} canEdit={space.canEdit} />
            )}
          </ErrorBoundary>
        </main>
      </div>

      {meta.isRunsCatalog && (
        <ErrorBoundary variant="section" featureName="Run Inspector">
          <RunInspector
            spaceId={space.spaceId}
            isProject={space.isProject}
            run={catalog.activeRun}
            activeGroup={activeView === 'all-runs' ? activeGroup : null}
            canEdit={space.canEdit}
          />
        </ErrorBoundary>
      )}

      {hasModalOpen && (
        <ModalHost
          spaceId={space.spaceId}
          isProject={space.isProject}
          groups={groups}
          runs={catalog.knownRuns}
        />
      )}
    </div>
  );
}

export default ExperimentsPage;
