import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { experimentKeys } from '../../../sdk/keys';
import { sdkNotify, sdkNotifyError } from '../../../sdk/ports';
import type {
  CapsuleAttestationPayload,
  CreateCapsulePayload,
  CreateProtocolPayload,
  ProtocolStep,
} from '../types/repro.types';
import { reproClient } from './repro.client';

export function useProtocolsQuery(spaceId: string | null, enabled = true) {
  return useQuery({
    queryKey: experimentKeys.protocols(spaceId ?? ''),
    queryFn: () => reproClient.listProtocols(spaceId ?? ''),
    enabled: Boolean(spaceId && enabled),
  });
}

export function useCreateProtocolMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateProtocolPayload) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return reproClient.createProtocol(spaceId, body);
    },
    onSuccess: (res) => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.protocols(spaceId) });
      }
      sdkNotify.success(`Protocol "${res.title}" created`, {
        id: 'exp-protocol-mutation',
      });
    },
    onError: (err) => {
      sdkNotifyError('Failed to create protocol', err, 'exp-protocol-create-err');
    },
  });
}

export function useUpdateProtocolStepsMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, steps }: { id: string; steps: ProtocolStep[] }) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return reproClient.updateProtocolSteps(spaceId, id, steps);
    },
    onSuccess: () => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.protocols(spaceId) });
      }
    },
    onError: (err) => {
      sdkNotifyError('Failed to update protocol steps', err, 'exp-prot-steps-err');
    },
  });
}

export function useCapsulesQuery(spaceId: string | null, enabled = true) {
  return useQuery({
    queryKey: experimentKeys.capsules(spaceId ?? ''),
    queryFn: () => reproClient.listCapsules(spaceId ?? ''),
    enabled: Boolean(spaceId && enabled),
  });
}

export function useCreateCapsuleMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateCapsulePayload) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return reproClient.createCapsule(spaceId, body);
    },
    onSuccess: (res) => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.capsules(spaceId) });
      }
      sdkNotify.success(`Capsule "${res.name}" packaged`, {
        id: 'exp-capsule-mutation',
      });
    },
    onError: (err) => {
      sdkNotifyError('Failed to package capsule', err, 'exp-capsule-create-err');
    },
  });
}

export function useCapsuleBundleMutation(spaceId: string | null) {
  return useMutation({
    mutationFn: (capsuleId: string) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return reproClient.getCapsuleBundle(spaceId, capsuleId);
    },
  });
}

export function useCapsuleBundleQuery(
  spaceId: string | null,
  capsuleId: string | null,
  enabled = true,
) {
  return useQuery({
    queryKey: ['experiments', spaceId ?? '', 'capsules', capsuleId ?? '', 'bundle'] as const,
    queryFn: () => reproClient.getCapsuleBundle(spaceId ?? '', capsuleId ?? ''),
    enabled: Boolean(spaceId && capsuleId && enabled),
  });
}

export function useDownloadCapsuleArchiveMutation(spaceId: string | null) {
  return useMutation({
    mutationFn: ({ capsuleId, filename }: { capsuleId: string; filename: string }) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return reproClient.downloadCapsuleArchive(spaceId, capsuleId, filename);
    },
    onError: (err) => {
      sdkNotifyError('Failed to export capsule archive', err, 'exp-export-capsule-err');
    },
  });
}

export function useDeleteProtocolMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (protocolId: string) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return reproClient.deleteProtocol(spaceId, protocolId);
    },
    onSuccess: () => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.protocols(spaceId) });
        void qc.invalidateQueries({ queryKey: ['experiments', spaceId, 'groups'] });
        void qc.invalidateQueries({ queryKey: experimentKeys.runsPrefix(spaceId) });
      }
      sdkNotify.success('Protocol deleted', { id: 'exp-protocol-mutation' });
    },
    onError: (err) => {
      sdkNotifyError('Failed to delete protocol', err, 'exp-protocol-mutation-err');
    },
  });
}

export function useDeleteCapsuleMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (capsuleId: string) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return reproClient.deleteCapsule(spaceId, capsuleId);
    },
    onSuccess: () => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.capsules(spaceId) });
      }
      sdkNotify.success('Capsule deleted', { id: 'exp-capsule-mutation' });
    },
    onError: (err) => {
      sdkNotifyError('Failed to delete capsule', err, 'exp-capsule-mutation-err');
    },
  });
}

export function useAttestCapsuleMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      capsuleId,
      body,
    }: {
      capsuleId: string;
      body: CapsuleAttestationPayload;
    }) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return reproClient.attestCapsule(spaceId, capsuleId, body);
    },
    onSuccess: (res) => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.capsules(spaceId) });
        void qc.invalidateQueries({
          queryKey: ['experiments', spaceId, 'audit-logs'],
        });
      }
      if (res.status === 'verified') {
        sdkNotify.success('Capsule attestation verified', {
          id: 'exp-capsule-attest',
        });
      } else {
        sdkNotify.error('Attestation drift exceeded tolerance', {
          id: 'exp-capsule-attest',
        });
      }
    },
    onError: (err) => {
      sdkNotifyError(
        'Failed to verify capsule attestation',
        err,
        'exp-capsule-attest-err',
      );
    },
  });
}

export function useAuditLogsQuery(
  spaceId: string | null,
  entityId?: string,
  enabled = true,
) {
  return useQuery({
    queryKey: ['experiments', spaceId ?? '', 'audit-logs', entityId ?? 'all'] as const,
    queryFn: () => reproClient.listAuditLogs(spaceId ?? '', entityId),
    enabled: Boolean(spaceId && enabled),
    staleTime: 10_000,
  });
}
