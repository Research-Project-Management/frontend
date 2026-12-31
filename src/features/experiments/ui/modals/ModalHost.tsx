'use client';

import React, { useMemo } from 'react';
import { useExperimentsUIStore } from '../../core/store/ui.store';
import { CreateArtifactModal } from '../../subsystems/artifacts/ui/CreateArtifactModal';
import { ExportFigureModal } from '../../subsystems/comparison/ui/ExportFigureModal';
import { ExportLatexModal } from '../../subsystems/comparison/ui/ExportLatexModal';
import { useProtocolsCoordinator } from '../../subsystems/reproducibility/core/repro.coordinator';
import { CreateCapsuleModal } from '../../subsystems/reproducibility/ui/CreateCapsuleModal';
import { CreateProtocolModal } from '../../subsystems/reproducibility/ui/CreateProtocolModal';
import { useSweepsCoordinator } from '../../subsystems/sweeps/core/sweep.coordinator';
import { CreateSweepModal } from '../../subsystems/sweeps/ui/CreateSweepModal';
import { IssueTokenModal } from '../../subsystems/telemetry/ui/IssueTokenModal';
import { ConnectSdkModal } from '../../subsystems/telemetry/ui/ConnectSdkModal';
import { RevokeTokenModal } from '../../subsystems/telemetry/ui/RevokeTokenModal';
import type { ExperimentItem } from '../../types/group.types';
import type { ExperimentRunItem } from '../../types/run.types';
import { DeleteGroupModal } from './DeleteGroupModal';
import { DeleteRunModal } from './DeleteRunModal';
import { GroupModal } from './GroupModal';
import { LogRunModal } from './LogRunModal';

interface ModalHostProps {
  spaceId: string | null;
  isProject?: boolean;
  groups: ExperimentItem[];
  runs: ExperimentRunItem[];
}

export function ModalHost({ spaceId, isProject = false, groups, runs }: ModalHostProps) {
  const activeModal = useExperimentsUIStore((s) => s.activeModal);
  const closeModal = useExperimentsUIStore((s) => s.closeModal);
  const activeView = useExperimentsUIStore((s) => s.activeView);
  const selectedRunIds = useExperimentsUIStore((s) => s.selectedRunIds);
  const compareRunIds = useExperimentsUIStore((s) => s.compareRunIds);
  const { allSweeps } = useSweepsCoordinator(spaceId, null);
  const { allProtocols } = useProtocolsCoordinator(spaceId);

  const checkedIds = useMemo(() => Array.from(selectedRunIds), [selectedRunIds]);
  const fallbackRunIds = activeView === 'compare-runs' ? compareRunIds : checkedIds;

  if (!activeModal) return null;

  const onOpenChange = (open: boolean) => {
    if (!open) closeModal();
  };

  switch (activeModal.id) {
    case 'create-group':
      return (
        <GroupModal
          open
          onOpenChange={onOpenChange}
          spaceId={spaceId}
          groups={groups}
          protocols={allProtocols}
        />
      );

    case 'rename-group':
      return (
        <GroupModal
          open
          onOpenChange={onOpenChange}
          spaceId={spaceId}
          groups={groups}
          protocols={allProtocols}
          editPayload={activeModal.payload}
        />
      );

    case 'delete-group':
      return (
        <DeleteGroupModal
          open
          onOpenChange={onOpenChange}
          spaceId={spaceId}
          payload={activeModal.payload}
        />
      );

    case 'log-run':
      return (
        <LogRunModal
          open
          onOpenChange={onOpenChange}
          spaceId={spaceId}
          groups={groups}
          sweeps={allSweeps}
          protocols={allProtocols}
          defaultGroupId={activeModal.payload?.experimentId}
        />
      );

    case 'delete-run':
      return (
        <DeleteRunModal
          open
          onOpenChange={onOpenChange}
          spaceId={spaceId}
          payload={activeModal.payload}
        />
      );

    case 'export-latex': {
      const targetIds =
        activeModal.payload?.runIds && activeModal.payload.runIds.length > 0
          ? activeModal.payload.runIds
          : fallbackRunIds;
      return (
        <ExportLatexModal
          open
          onOpenChange={onOpenChange}
          spaceId={spaceId}
          isProject={isProject}
          runs={runs}
          targetRunIds={targetIds}
          metricDirections={activeModal.payload?.metricDirections}
        />
      );
    }

    case 'export-figure': {
      const targetIds =
        activeModal.payload?.runIds && activeModal.payload.runIds.length > 0
          ? activeModal.payload.runIds
          : fallbackRunIds;
      return (
        <ExportFigureModal
          open
          onOpenChange={onOpenChange}
          spaceId={spaceId}
          isProject={isProject}
          runs={runs}
          targetRunIds={targetIds}
          defaultMetricKey={activeModal.payload?.metricKeys?.[0]}
        />
      );
    }

    case 'create-sweep':
      return (
        <CreateSweepModal
          open
          onOpenChange={onOpenChange}
          spaceId={spaceId}
          groups={groups}
          defaultGroupId={activeModal.payload?.experimentId}
        />
      );

    case 'create-artifact':
      return (
        <CreateArtifactModal
          open
          onOpenChange={onOpenChange}
          spaceId={spaceId}
        />
      );

    case 'create-protocol':
      return (
        <CreateProtocolModal
          open
          onOpenChange={onOpenChange}
          spaceId={spaceId}
        />
      );

    case 'create-capsule':
      return (
        <CreateCapsuleModal
          open
          onOpenChange={onOpenChange}
          spaceId={spaceId}
          runs={runs}
          defaultRunId={activeModal.payload?.runId}
        />
      );

    case 'issue-token':
      return (
        <IssueTokenModal
          open
          onOpenChange={onOpenChange}
          spaceId={spaceId}
          groups={groups}
        />
      );

    case 'connect-sdk':
      return (
        <ConnectSdkModal
          open
          onOpenChange={onOpenChange}
          spaceId={spaceId}
          groups={groups}
          defaultGroupId={activeModal.payload?.experimentId}
        />
      );

    case 'revoke-token':
      return (
        <RevokeTokenModal
          open
          onOpenChange={onOpenChange}
          spaceId={spaceId}
          payload={activeModal.payload}
        />
      );

    default:
      return null;
  }
}
