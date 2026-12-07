'use client';

import { useCallback, useMemo } from 'react';
import { triggerTextFileDownload } from '../../../core/adapters/download.adapter';
import { ensureExperimentsPortsRegistered } from '../../../core/coordinator/ports.bootstrap';
import { useExperimentsUIStore } from '../../../core/store/ui.store';
import { sdkNotify } from '../../../sdk/ports';
import {
  buildCapsuleMarkdown,
  filterCapsules,
  filterProtocols,
  serializeCapsuleManifest,
  slugifyCapsuleFilename,
} from '../domain/repro.domain';
import {
  useCapsuleBundleMutation,
  useCapsuleBundleQuery,
  useCapsulesQuery,
  useCreateCapsuleMutation,
  useCreateProtocolMutation,
  useDeleteCapsuleMutation,
  useDeleteProtocolMutation,
  useDownloadCapsuleArchiveMutation,
  useProtocolsQuery,
  useUpdateProtocolStepsMutation,
} from '../sdk/repro.queries';
import type { CapsuleItem } from '../types/repro.types';

ensureExperimentsPortsRegistered();

export function useProtocolsCoordinator(spaceId: string | null) {
  const query = useProtocolsQuery(spaceId);
  const searchQuery = useExperimentsUIStore((s) => s.searchQuery);
  const createMutation = useCreateProtocolMutation(spaceId);
  const stepsMutation = useUpdateProtocolStepsMutation(spaceId);
  const deleteMutation = useDeleteProtocolMutation(spaceId);

  const allProtocols = useMemo(() => query.data ?? [], [query.data]);
  const visibleProtocols = useMemo(
    () => filterProtocols(allProtocols, searchQuery),
    [allProtocols, searchQuery],
  );

  return {
    allProtocols,
    visibleProtocols,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    createProtocol: createMutation.mutateAsync,
    isCreating: createMutation.isPending,
    updateSteps: stepsMutation.mutate,
    deleteProtocol: deleteMutation.mutateAsync,
    isDeleting: deleteMutation.isPending,
  };
}

export function useCapsuleBundlePreviewCoordinator(
  spaceId: string | null,
  capsuleId: string | null,
  enabled = true,
) {
  const query = useCapsuleBundleQuery(spaceId, capsuleId, enabled);
  return {
    bundle: query.data ?? null,
    isLoading: query.isLoading,
  };
}

export function useCapsulesCoordinator(spaceId: string | null) {
  const query = useCapsulesQuery(spaceId);
  const searchQuery = useExperimentsUIStore((s) => s.searchQuery);
  const createMutation = useCreateCapsuleMutation(spaceId);
  const bundleMutation = useCapsuleBundleMutation(spaceId);
  const archiveMutation = useDownloadCapsuleArchiveMutation(spaceId);
  const deleteMutation = useDeleteCapsuleMutation(spaceId);

  const visibleCapsules = useMemo(
    () => filterCapsules(query.data ?? [], searchQuery),
    [query.data, searchQuery],
  );

  const downloadCapsuleFile = useCallback(
    async (
      capsule: CapsuleItem,
      target: 'manifest' | 'readme' | 'archive',
      runName?: string,
    ) => {
      if (target === 'archive') {
        const slug = slugifyCapsuleFilename(capsule.name);
        await archiveMutation.mutateAsync({
          capsuleId: capsule.id,
          filename: `${slug}-capsule.zip`,
        });
        return;
      }
      try {
        const bundle = await bundleMutation.mutateAsync(capsule.id);
        if (target === 'manifest') {
          const targetFile = `${bundle.filenameSlug}-capsule.json`;
          triggerTextFileDownload(
            targetFile,
            bundle.manifestJson,
            'application/json;charset=utf-8',
          );
          sdkNotify.success(`Exported ${targetFile}`, { id: 'exp-export-capsule' });
        } else {
          const targetFile = `${bundle.filenameSlug}-README.md`;
          triggerTextFileDownload(
            targetFile,
            bundle.readmeMarkdown,
            'text/markdown;charset=utf-8',
          );
          sdkNotify.success(`Exported ${targetFile}`, { id: 'exp-export-capsule' });
        }
      } catch (_err) {
        // Fallback to local capsule snapshot if bundle endpoint fails transiently
        const slug = slugifyCapsuleFilename(capsule.name);
        if (target === 'manifest') {
          const targetFile = `${slug}-capsule.json`;
          triggerTextFileDownload(
            targetFile,
            serializeCapsuleManifest(capsule),
            'application/json;charset=utf-8',
          );
          sdkNotify.success(`Exported ${targetFile}`, { id: 'exp-export-capsule' });
        } else {
          const targetFile = `${slug}-README.md`;
          triggerTextFileDownload(
            targetFile,
            buildCapsuleMarkdown(capsule, runName),
            'text/markdown;charset=utf-8',
          );
          sdkNotify.success(`Exported ${targetFile}`, { id: 'exp-export-capsule' });
        }
      }
    },
    [archiveMutation, bundleMutation],
  );

  return {
    visibleCapsules,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    createCapsule: createMutation.mutateAsync,
    isCreating: createMutation.isPending,
    downloadCapsuleFile,
    isDownloadingBundle: bundleMutation.isPending || archiveMutation.isPending,
    deleteCapsule: deleteMutation.mutateAsync,
    isDeleting: deleteMutation.isPending,
  };
}
