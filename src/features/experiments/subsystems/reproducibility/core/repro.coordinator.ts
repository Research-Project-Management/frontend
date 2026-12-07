'use client';

import { useCallback, useMemo } from 'react';
import { triggerTextFileDownload } from '../../../core/adapters/download.adapter';
import { copyTextWithFeedback } from '../../../core/adapters/env.adapter';
import { experimentsNotify } from '../../../core/adapters/notify.adapter';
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
  useAttestCapsuleMutation,
  useAuditLogsQuery,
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

  const copyCommand = useCallback(async (text: string) => {
    const ok = await copyTextWithFeedback(text);
    if (ok) {
      experimentsNotify.success('Copied command', { id: 'exp-clipboard' });
    } else {
      experimentsNotify.error('Failed to copy command', { id: 'exp-clipboard' });
    }
  }, []);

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
    copyCommand,
  };
}

export function useCapsuleBundlePreviewCoordinator(
  spaceId: string | null,
  capsuleId: string | null,
  enabled = true,
) {
  const query = useCapsuleBundleQuery(spaceId, capsuleId, enabled);

  const copyBundleFile = useCallback(async (filename: string, content: string) => {
    const ok = await copyTextWithFeedback(content);
    if (ok) {
      experimentsNotify.success(`Copied ${filename}`, { id: 'exp-clipboard' });
    } else {
      experimentsNotify.error(`Failed to copy ${filename}`, { id: 'exp-clipboard' });
    }
  }, []);

  const downloadBundleFile = useCallback(
    (filename: string, content: string, slug?: string) => {
      const targetName = slug && !filename.startsWith(slug) ? `${slug}-${filename}` : filename;
      const mime = filename.endsWith('.json')
        ? 'application/json;charset=utf-8'
        : filename.endsWith('.md')
          ? 'text/markdown;charset=utf-8'
          : 'text/plain;charset=utf-8';
      triggerTextFileDownload(targetName, content, mime);
      sdkNotify.success(`Exported ${targetName}`, { id: 'exp-export-capsule' });
    },
    [],
  );

  return {
    bundle: query.data ?? null,
    isLoading: query.isLoading,
    copyBundleFile,
    downloadBundleFile,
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

export function useCapsuleAttestationCoordinator(
  spaceId: string | null,
  capsuleId: string | null,
) {
  const attestMutation = useAttestCapsuleMutation(spaceId);
  const auditQuery = useAuditLogsQuery(
    spaceId,
    capsuleId ?? undefined,
    Boolean(capsuleId),
  );

  return {
    attestCapsule: attestMutation.mutateAsync,
    isAttesting: attestMutation.isPending,
    auditChainValid: auditQuery.data?.chainValid ?? true,
    auditEntries: auditQuery.data?.items ?? [],
  };
}

export function useSpaceAuditLogsCoordinator(
  spaceId: string | null,
  enabled = true,
) {
  const auditQuery = useAuditLogsQuery(spaceId, undefined, enabled);
  return {
    items: auditQuery.data?.items ?? [],
    chainValid: auditQuery.data?.chainValid ?? true,
    brokenAtIndex: auditQuery.data?.brokenAtIndex ?? null,
    totalEntries: auditQuery.data?.totalEntries ?? 0,
    isLoading: auditQuery.isLoading,
  };
}
