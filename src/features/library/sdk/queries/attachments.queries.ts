"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { sdkNotify as toast } from '@/features/library/sdk/ports';
import {
  AttachmentsService,
  UploadService,
  resolveLibraryUrl,
  resolveLibraryRawPath,
} from "../clients/attachments.client";
import { ExportsService } from "../clients/citations.client";
import type { ItemAttachment } from "@/features/library/types/core.types";

export type UploadedMultipartFile = Awaited<ReturnType<typeof UploadService.uploadMultipart>>;
export const uploadLibraryFileMultipart = UploadService.uploadMultipart;
export const deleteUnattachedLibraryFile = UploadService.deleteUnattachedFile;

export function resolveAttachmentDownloadUrl(
  fileId: string,
  spaceId?: string,
): string {
  return resolveLibraryUrl(
    "extraction",
    `/files/${encodeURIComponent(fileId)}/content`,
    spaceId,
  );
}

export function resolveAttachmentRawPath(rawUrl: string): string {
  return resolveLibraryRawPath(rawUrl, "extraction");
}
import {
  itemKeys,
  libraryKeys,
  attachmentKeys,
  citationKeys,
  exportKeys,
  readerQueryKeys,
  normalizeSpaceId,
} from "@/features/library/sdk/query-keys";
import { invalidateLibraryCatalogDependencies } from "./cache-patcher.queries";

export { attachmentKeys, citationKeys, exportKeys };

// ── Citation & Export Queries ─────────────────────────────────────────────────


export function useAttachments(
  spaceIdOrOptions?: string | { spaceId?: string },
  itemId?: string,
) {
  const spaceId = normalizeSpaceId(
    typeof spaceIdOrOptions === "string"
      ? spaceIdOrOptions
      : spaceIdOrOptions?.spaceId || "",
  );

  const queryClient = useQueryClient();

  const attachmentsQuery = useQuery({
    queryKey: attachmentKeys.byItem(spaceId, itemId || ""),
    queryFn: () =>
      AttachmentsService.list(spaceId || "", itemId || ""),
    enabled: Boolean(itemId),
    staleTime: 30_000,
  });

  const addMutation = useMutation({
    mutationFn: (data: Partial<ItemAttachment>) =>
      AttachmentsService.create(
        spaceId || "",
        itemId || "",
        data as Record<string, unknown>,
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: attachmentKeys.byItem(spaceId, itemId),
      });
      if (itemId) {
        void queryClient.invalidateQueries({
          queryKey: readerQueryKeys.item(spaceId, itemId),
        });
      }
      void invalidateLibraryCatalogDependencies(queryClient, spaceId, {
        itemId,
        itemsList: true,
        counts: true,
      });
      toast.success("Attachment added", { id: "attachment-mutation" });
    },
    onError: (err: Error) => {
      toast.error("Failed to add attachment", {
        description: err.message || "Please try again.",
        id: "attachment-mutation",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async ({
      attachmentId,
      itemId: callerItemId,
    }: {
      attachmentId: string;
      itemId?: string;
    }) => {
      await AttachmentsService.delete(spaceId || "", attachmentId);
      return { itemId: callerItemId };
    },
    onMutate: async ({ attachmentId, itemId: callerItemId }) => {
      const effectiveItemId = callerItemId || itemId;
      const key = attachmentKeys.byItem(spaceId, effectiveItemId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Array<{ id: string }>>(key);
      queryClient.setQueryData<Array<{ id: string }>>(key, (old) =>
        Array.isArray(old) ? old.filter((a) => a.id !== attachmentId) : old,
      );
      return { previous, key };
    },
    onSuccess: (result) => {
      const effectiveItemId = result.itemId || itemId;
      void queryClient.invalidateQueries({
        queryKey: attachmentKeys.byItem(spaceId, effectiveItemId),
      });
      if (effectiveItemId) {
        void queryClient.invalidateQueries({
          queryKey: readerQueryKeys.item(spaceId, effectiveItemId),
        });
      }
      void invalidateLibraryCatalogDependencies(queryClient, spaceId, {
        itemId: effectiveItemId,
        itemsList: true,
        counts: true,
      });
      toast.success("Attachment deleted", { id: "attachment-mutation" });
    },
    onError: (err: Error, _vars, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(context.key, context.previous);
      }
      toast.error("Failed to delete attachment", {
        description: err.message || "Please try again.",
        id: "attachment-mutation",
      });
    },
  });

  const setPrimaryMutation = useMutation({
    mutationFn: (attachmentId: string) =>
      AttachmentsService.setPrimary(
        spaceId || "",
        itemId || "",
        attachmentId,
      ),
    onMutate: async (attachmentId: string) => {
      const key = attachmentKeys.byItem(spaceId, itemId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous =
        queryClient.getQueryData<Array<{ id: string; isPrimary?: boolean; attachmentType?: string }>>(
          key,
        );
      const mapAttachmentList = <T extends { id?: string; isPrimary?: boolean; attachmentType?: string }>(
        list: T[],
      ): T[] =>
        list.map((a) => ({
          ...a,
          isPrimary: a.id === attachmentId,
          attachmentType:
            a.id === attachmentId
              ? 'primary_pdf'
              : a.attachmentType === 'primary_pdf'
                ? 'supplementary'
                : a.attachmentType,
        }));

      queryClient.setQueryData<Array<{ id: string; isPrimary?: boolean; attachmentType?: string }>>(
        key,
        (old) => (Array.isArray(old) ? mapAttachmentList(old) : old),
      );

      if (itemId) {
        queryClient.setQueryData(itemKeys.byId(spaceId, itemId), (old: unknown) => {
          if (!old || typeof old !== 'object') return old;
          const rec = old as { attachments?: Array<{ id?: string; isPrimary?: boolean; attachmentType?: string }> };
          if (!Array.isArray(rec.attachments)) return old;
          return { ...rec, attachments: mapAttachmentList(rec.attachments) };
        });
      }
      return { previous, key };
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: attachmentKeys.byItem(spaceId, itemId),
      });
      if (itemId) {
        void queryClient.invalidateQueries({
          queryKey: readerQueryKeys.item(spaceId, itemId),
        });
      }
      void queryClient.invalidateQueries({
        queryKey: libraryKeys.readerBootstrapScope(spaceId, itemId),
      });
      void invalidateLibraryCatalogDependencies(queryClient, spaceId, {
        itemId,
        itemsList: true,
      });
      toast.success("Set as primary document", {
        id: "primary-attachment-mutation",
      });
    },
    onError: (err: Error, _vars, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(context.key, context.previous);
      }
      toast.error("Failed to set primary document", {
        description: err.message || "Please try again.",
        id: "primary-attachment-mutation",
      });
    },
  });

  return {
    attachments: attachmentsQuery.data ?? [],
    isLoading: attachmentsQuery.isLoading,
    error: attachmentsQuery.error,
    add: addMutation.mutateAsync,
    remove: deleteMutation.mutateAsync,
    setPrimary: setPrimaryMutation.mutateAsync,
    isAdding: addMutation.isPending,
    isDeleting: deleteMutation.isPending,
    isSettingPrimary: setPrimaryMutation.isPending,
  };
}

export function useRenameAttachment(spaceId?: string) {
  const queryClient = useQueryClient();
  const effectiveSpaceId = normalizeSpaceId(spaceId);

  return useMutation({
    mutationFn: ({
      attachmentId,
      filename,
      pattern,
    }: {
      attachmentId: string;
      filename?: string;
      pattern?: string;
    }) =>
      AttachmentsService.rename(effectiveSpaceId, attachmentId, {
        filename,
        pattern,
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({
        queryKey: libraryKeys.attachmentsAll(effectiveSpaceId),
      });
      if (res?.attachment?.itemId) {
        void queryClient.invalidateQueries({
          queryKey: libraryKeys.attachments(effectiveSpaceId, res.attachment.itemId),
        });
        void queryClient.invalidateQueries({
          queryKey: readerQueryKeys.item(effectiveSpaceId, res.attachment.itemId),
        });
      }
      void queryClient.invalidateQueries({ queryKey: itemKeys.all(effectiveSpaceId) });
      toast.success("File renamed", {
        description: `Renamed to "${res.newFilename}"`,
        id: "attachment-rename",
      });
    },
    onError: (err: Error) => {
      toast.error("Rename failed", {
        description: err.message || "Could not rename file.",
        id: "attachment-rename",
      });
    },
  });
}

export function useBatchRenameAttachmentsMutation(spaceId?: string) {
  const queryClient = useQueryClient();
  const effectiveSpaceId = normalizeSpaceId(spaceId);

  return useMutation({
    mutationFn: (dto: {
      itemIds?: string[];
      attachmentIds?: string[];
      pattern?: string;
    }) => AttachmentsService.batchRename(effectiveSpaceId, dto),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({
        queryKey: libraryKeys.attachmentsAll(effectiveSpaceId),
      });
      void queryClient.invalidateQueries({ queryKey: itemKeys.all(effectiveSpaceId) });
      const renamedCount = res.renamedCount ?? 0;
      if (renamedCount === 0) {
        toast.info('Attachments are already up to date', {
          description: 'No attachment filenames needed to be changed.',
          id: 'attachment-batch-rename',
        });
        return;
      }

      toast.success('Attachments renamed', {
        description: `Renamed ${renamedCount} attachment${renamedCount === 1 ? '' : 's'} from parent metadata.`,
        id: 'attachment-batch-rename',
      });
    },
    onError: (err: Error) => {
      toast.error("Batch rename failed", {
        description: err.message || "Could not batch rename attachments.",
        id: "attachment-batch-rename",
      });
    },
  });
}

export function useUploadAttachmentMutation(spaceId?: string) {
  const effectiveSpaceId = normalizeSpaceId(spaceId);

  return useMutation({
    mutationFn: (
      fileOrInput:
        | File
        | {
            file: File;
            spaceId?: string;
            onProgress?: (percent: number) => void;
            signal?: AbortSignal;
          },
    ) => {
      if (
        fileOrInput instanceof File ||
        (typeof fileOrInput === "object" &&
          "name" in fileOrInput &&
          !("file" in fileOrInput))
      ) {
        return UploadService.uploadMultipart(effectiveSpaceId, fileOrInput);
      }
      const { file, spaceId: overrideScope, onProgress, signal } = fileOrInput;
      const targetScope = overrideScope
        ? normalizeSpaceId(overrideScope)
        : effectiveSpaceId;
      return UploadService.uploadMultipart(targetScope, file, {
        onProgress,
        signal,
      });
    },
  });
}

export function useDownloadAnnotatedPdfMutation(spaceId?: string) {
  const effectiveSpaceId = normalizeSpaceId(spaceId);

  return useMutation({
    mutationFn: async (
      itemIdOrInput:
        | string
        | {
            itemId: string;
            filename?: string;
            fallbackFilename?: string;
            attachmentId?: string;
            spaceId?: string;
          },
    ) => {
      const res =
        typeof itemIdOrInput === "string"
          ? await ExportsService.downloadAnnotatedPdf(
              effectiveSpaceId,
              itemIdOrInput,
            )
          : await ExportsService.downloadAnnotatedPdf(
              itemIdOrInput.spaceId
                ? normalizeSpaceId(itemIdOrInput.spaceId)
                : effectiveSpaceId,
              itemIdOrInput.itemId,
              itemIdOrInput.filename ||
                itemIdOrInput.fallbackFilename ||
                `annotated_${itemIdOrInput.itemId}.pdf`,
              itemIdOrInput.attachmentId,
            );

      if (typeof window !== "undefined" && typeof document !== "undefined") {
        const url = URL.createObjectURL(res.blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = res.filename;
        document.body.appendChild(a);
        try {
          a.click();
        } finally {
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 10_000);
        }
      }

      return { filename: res.filename, mimeType: res.mimeType };
    },
  });
}

