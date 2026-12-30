import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { experimentKeys } from '../../../sdk/keys';
import { sdkNotify, sdkNotifyError } from '../../../sdk/ports';
import type {
  ArtifactKind,
  ArtifactStage,
  CreateArtifactPayload,
  LinkArtifactPayload,
} from '../types/artifact.types';
import { artifactClient } from './artifact.client';

export function useArtifactsQuery(
  spaceId: string | null,
  kind?: ArtifactKind,
  stage?: ArtifactStage,
  enabled = true,
) {
  return useQuery({
    queryKey: experimentKeys.artifacts(spaceId ?? '', kind, stage),
    queryFn: () => artifactClient.list(spaceId ?? '', kind, stage),
    enabled: Boolean(spaceId && enabled),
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
        void qc.invalidateQueries({ queryKey: experimentKeys.artifactsPrefix(spaceId) });
      }
      sdkNotify.success(`Artifact "${res.artifact.name}" registered`, {
        id: 'exp-artifact-mutation',
        description: res.deduplicated
          ? 'Linked existing file via SHA-256 digest.'
          : undefined,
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
      sdkNotifyError('Failed to download artifact', err, 'exp-art-download-err');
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
    onSuccess: (_res, variables) => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.artifactsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.runsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.runById(spaceId, variables.runId) });
      }
    },
    onError: (err) => {
      sdkNotifyError('Failed to link artifact', err, 'exp-art-link-err');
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
    onSuccess: (_res, variables) => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.artifactsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.runsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.runById(spaceId, variables.runId) });
      }
    },
    onError: (err) => {
      sdkNotifyError('Failed to unlink artifact', err, 'exp-art-unlink-err');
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
        void qc.invalidateQueries({ queryKey: experimentKeys.artifactsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.runsPrefix(spaceId) });
      }
    },
    onError: (err) => {
      sdkNotifyError('Failed to update artifact stage', err, 'exp-art-stage-err');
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
        void qc.invalidateQueries({ queryKey: experimentKeys.artifactsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.runsPrefix(spaceId) });
      }
      sdkNotify.success('Artifact deleted', { id: 'exp-artifact-mutation' });
    },
    onError: (err) => {
      sdkNotifyError('Failed to delete artifact', err, 'exp-artifact-mutation-err');
    },
  });
}
