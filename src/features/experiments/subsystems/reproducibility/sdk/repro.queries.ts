import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { experimentKeys } from '../../../sdk/keys';
import { sdkNotify } from '../../../sdk/ports';
import type {
  CreateCapsulePayload,
  CreateProtocolPayload,
  ProtocolStep,
} from '../types/repro.types';
import { reproClient } from './repro.client';

export function useProtocolsQuery(spaceId: string | null) {
  return useQuery({
    queryKey: experimentKeys.protocols(spaceId ?? ''),
    queryFn: () => reproClient.listProtocols(spaceId ?? ''),
    enabled: Boolean(spaceId),
  });
}

export function useCreateProtocolMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateProtocolPayload) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return reproClient.createProtocol(spaceId, body);
    },
    onSuccess: () => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.protocols(spaceId) });
      }
      sdkNotify.success('Research protocol saved', { id: 'exp-prot-create' });
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to create protocol', {
        id: 'exp-prot-create-err',
      });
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
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to update protocol steps', {
        id: 'exp-prot-steps-err',
      });
    },
  });
}

export function useCapsulesQuery(spaceId: string | null) {
  return useQuery({
    queryKey: experimentKeys.capsules(spaceId ?? ''),
    queryFn: () => reproClient.listCapsules(spaceId ?? ''),
    enabled: Boolean(spaceId),
  });
}

export function useCreateCapsuleMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateCapsulePayload) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return reproClient.createCapsule(spaceId, body);
    },
    onSuccess: () => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.capsules(spaceId) });
      }
      sdkNotify.success('Reproducibility capsule packaged', { id: 'exp-cap-create' });
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to package capsule', {
        id: 'exp-cap-create-err',
      });
    },
  });
}

export function useCapsuleBundleMutation(spaceId: string | null) {
  return useMutation({
    mutationFn: (capsuleId: string) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return reproClient.getCapsuleBundle(spaceId, capsuleId);
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to export capsule bundle', {
        id: 'exp-cap-bundle-err',
      });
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
    onSuccess: () => {
      sdkNotify.success('Downloaded reproducibility capsule .zip archive', {
        id: 'exp-cap-dl-zip',
      });
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to download capsule archive', {
        id: 'exp-cap-dl-zip-err',
      });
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
        void qc.invalidateQueries({ queryKey: experimentKeys.all(spaceId) });
      }
      sdkNotify.success('Protocol removed', { id: 'exp-prot-del' });
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to delete protocol', {
        id: 'exp-prot-del-err',
      });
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
      sdkNotify.success('Capsule deleted', { id: 'exp-cap-del' });
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to delete capsule', {
        id: 'exp-cap-del-err',
      });
    },
  });
}
