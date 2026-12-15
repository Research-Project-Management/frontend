'use client';

import React, { Suspense, useEffect, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { APP_EVENTS, onAppEvent } from '@/config/events';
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
import { ArtifactFilterPopover } from '../../subsystems/artifacts/ui/ArtifactFilterPopover';
import { CompareToolbarControls } from '../../subsystems/comparison/ui/CompareToolbarControls';
import { SpaceAuditLogPopover } from '../../subsystems/reproducibility/ui/SpaceAuditLogPopover';
import { SweepFilterPopover } from '../../subsystems/sweeps/ui/SweepFilterPopover';
import { TokenQuickstartPopover } from '../../subsystems/telemetry/ui/TokenQuickstartPopover';
import type { ExperimentsViewId } from '../../types/common.types';
import type { ExperimentItem } from '../../types/group.types';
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

/** Isolated subscriber for subsystem toolbar filters so toggling them never re-renders ExperimentsPage. */
function ExperimentsToolbarSlot({
  activeView,
  spaceId,
  groups,
}: {
  activeView: ExperimentsViewId;
  spaceId: string | null;
  groups: ExperimentItem[];
}) {
  const compareDiffsOnly = useExperimentsUIStore((s) => s.compareDiffsOnly);
  const setCompareDiffsOnly = useExperimentsUIStore((s) => s.setCompareDiffsOnly);
  const sweepMethod = useExperimentsUIStore((s) => s.sweepMethod);
  const setSweepMethod = useExperimentsUIStore((s) => s.setSweepMethod);
  const artifactKind = useExperimentsUIStore((s) => s.artifactKind);
  const setArtifactKind = useExperimentsUIStore((s) => s.setArtifactKind);
  const artifactStage = useExperimentsUIStore((s) => s.artifactStage);
  const setArtifactStage = useExperimentsUIStore((s) => s.setArtifactStage);

  if (activeView === 'compare-runs') {
    return (
      <CompareToolbarControls
        diffsOnly={compareDiffsOnly}
        onDiffsOnlyChange={setCompareDiffsOnly}
      />
    );
  }
  if (activeView === 'sweeps') {
    return <SweepFilterPopover method={sweepMethod} onMethodChange={setSweepMethod} />;
  }
  if (activeView === 'artifacts') {
    return (
      <ArtifactFilterPopover
        kind={artifactKind}
        stage={artifactStage}
        onKindChange={setArtifactKind}
        onStageChange={setArtifactStage}
      />
    );
  }
  if (activeView === 'capsules') {
    return <SpaceAuditLogPopover spaceId={spaceId} />;
  }
  if (activeView === 'tokens') {
    return <TokenQuickstartPopover spaceId={spaceId} groups={groups} />;
  }
  return null;
}

/** Handles global Cmd+K / ?create=1 triggers to open the Create Experiment modal cleanly. */
function ExperimentsCommandBridge({ isReady }: { isReady: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    return onAppEvent(APP_EVENTS.OPEN_NEW_EXPERIMENT_MODAL, () => {
      useExperimentsUIStore.getState().openModal('create-group');
    });
  }, []);

  useEffect(() => {
    if (!isReady || searchParams.get('create') !== '1') return;
    useExperimentsUIStore.getState().openModal('create-group');
    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.delete('create');
    const nextQuery = nextParams.toString();
    router.replace(nextQuery ? `${pathname}?${nextQuery}` : pathname, { scroll: false });
  }, [isReady, pathname, router, searchParams]);

  return null;
}

export function ExperimentsPage({ projectId }: ExperimentsPageProps) {
  const isHydrated = useIsHydrated();
  const space = useExperimentsWorkspaceCoordinator(projectId);
  const activeView = useExperimentsUIStore((s) => s.activeView);
  const catalogSearchQuery = useExperimentsUIStore((s) => s.catalogSearchQuery);
  const hasModalOpen = useExperimentsUIStore((s) => Boolean(s.activeModal));

  const { groups, deletedGroups, activeGroup } = useExperimentGroupsCoordinator(
    space.spaceId,
    { waitForBootstrap: space.isBootstrapping },
  );
  const catalog = useRunsCatalogCoordinator(space.spaceId, {
    waitForBootstrap: space.isBootstrapping,
  });
  const { emptyTrash, isEmptyingTrash } = useRunMutationsCoordinator(space.spaceId);
  const isWorkspaceReady =
    isHydrated &&
    !((space.isLoading || space.isBootstrapping) && groups.length === 0 && catalog.visibleRuns.length === 0);

  if (!isWorkspaceReady) {
    return <WorkspaceRowListSkeleton rows={10} variant="work-items" />;
  }

  const meta = getViewHeaderMeta(activeView, activeGroup);
  const hasActiveRunFilters =
    Boolean(catalogSearchQuery.trim()) || catalog.activeFilterCount > 0;

  return (
    <div className="flex h-full min-h-0 w-full bg-background relative select-none">
      <Suspense fallback={null}>
        <ExperimentsCommandBridge isReady={isWorkspaceReady} />
      </Suspense>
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
          toolbarSlot={
            <ExperimentsToolbarSlot
              activeView={activeView}
              spaceId={space.spaceId}
              groups={groups}
            />
          }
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
                isLoading={catalog.isLoading || space.isBootstrapping}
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
              />
            )}

            {activeView === 'sweeps' && (
              <SweepView
                spaceId={space.spaceId}
                groups={groups}
                canEdit={space.canEdit}
              />
            )}

            {activeView === 'artifacts' && (
              <ArtifactView spaceId={space.spaceId} canEdit={space.canEdit} />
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
