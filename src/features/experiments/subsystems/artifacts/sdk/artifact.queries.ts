import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { experimentKeys } from '../../../sdk/keys';
import { sdkNotify } from '../../../sdk/ports';
import type {
  ArtifactKind,
  ArtifactStage,
  CreateArtifactPayload,
  LinkArtifactPayload,
} from '../types/artifact.types';
import { artifactClient } from './artifact.client';

export function useArtifactsQuery(spaceId: string | null, kind?: ArtifactKind) {
  return useQuery({
    queryKey: experimentKeys.artifacts(spaceId ?? '', kind),
    queryFn: () => artifactClient.list(spaceId ?? '', kind),
    enabled: Boolean(spaceId),
  });
}

export function useCreateArtifactMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      body: CreateArtifactPayload;
      file?: File | null;
      onProgress?: (pct: number) => void;
    }) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      if (input.file) {
        return artifactClient.uploadAndRegisterCas(
          spaceId,
          input.file,
          input.body,
          input.onProgress,
        );
      }
      const artifact = await artifactClient.create(spaceId, input.body);
      return { artifact, deduplicated: false };
    },
    onSuccess: (res) => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.all(spaceId) });
      }
      sdkNotify.success(
        res.deduplicated
          ? 'Instant SHA-256 CAS match — 0 bytes re-uploaded'
          : 'Artifact registered',
        { id: 'exp-art-create' },
      );
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to register artifact', {
        id: 'exp-art-create-err',
      });
    },
  });
}

export function useDownloadArtifactMutation(spaceId: string | null) {
  return useMutation({
    mutationFn: (artifactId: string) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return artifactClient.downloadBinary(spaceId, artifactId);
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to download artifact', {
        id: 'exp-art-download-err',
      });
    },
  });
}

export function useLinkArtifactMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ artifactId, runId, role }: LinkArtifactPayload) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return artifactClient.linkToRun(spaceId, artifactId, runId, role);
    },
    onSuccess: () => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.all(spaceId) });
      }
      sdkNotify.success('Artifact linked to run', { id: 'exp-art-link' });
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to link artifact', {
        id: 'exp-art-link-err',
      });
    },
  });
}

export function useUnlinkArtifactMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ artifactId, runId, role }: LinkArtifactPayload) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return artifactClient.unlinkFromRun(spaceId, artifactId, runId, role);
    },
    onSuccess: () => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.all(spaceId) });
      }
      sdkNotify.success('Artifact unlinked from run', { id: 'exp-art-unlink' });
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to unlink artifact', {
        id: 'exp-art-unlink-err',
      });
    },
  });
}

export function useUpdateArtifactStageMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, stage }: { id: string; stage: ArtifactStage }) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return artifactClient.updateStage(spaceId, id, stage);
    },
    onSuccess: () => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.all(spaceId) });
      }
      sdkNotify.success('Artifact stage updated', { id: 'exp-art-stage' });
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to update stage', {
        id: 'exp-art-stage-err',
      });
    },
  });
}

export function useDeleteArtifactMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return artifactClient.remove(spaceId, id);
    },
    onSuccess: () => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.all(spaceId) });
      }
      sdkNotify.success('Artifact removed', { id: 'exp-art-delete' });
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to remove artifact', {
        id: 'exp-art-delete-err',
      });
    },
  });
}
