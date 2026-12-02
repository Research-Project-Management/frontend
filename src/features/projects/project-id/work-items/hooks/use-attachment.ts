'use client';

import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useUpload } from '@/shared/hooks/use-upload';
import { workItemApi } from '@/features/projects/project-id/work-items/services/item.service';
import { itemToast } from './use-crud';

export const attachmentKeys = {
  item: (workItemId: string) => ['work-items', workItemId, 'attachments'] as const,
};

export const useInvalidateItemAttachments = () => {
  const queryClient = useQueryClient();
  return useCallback(
    (workItemId?: string | null) => {
      if (workItemId) {
        queryClient.invalidateQueries({ queryKey: attachmentKeys.item(workItemId) });
        queryClient.invalidateQueries({ queryKey: ['work-item-activity', workItemId] });
      }
      queryClient.invalidateQueries({ queryKey: ['work-items'] });
    },
    [queryClient]
  );
};

export const useUploadFilesWithToast = () => {
  const { uploadFileDetailed } = useUpload();
  return useCallback(
    async (
      files: File[],
      options?: {
        showSuccessToast?: boolean;
        successMessage?: string;
        errorMessage?: string;
        projectId?: string;
      }
    ) => {
      try {
        const results = await Promise.all(
          files.map(async (file) => {
            const res = await uploadFileDetailed(file, {
              prefix: options?.projectId
                ? `project/${options.projectId}`
                : undefined,
            });
            return { file, url: res.url, fileId: res.fileId };
          })
        );
        if (options?.showSuccessToast ?? true) {
          itemToast.success(options?.successMessage || 'File attached successfully', 'upload');
        }
        return results;
      } catch (err) {
        itemToast.error(err, options?.errorMessage || 'Failed to upload file', 'upload');
        throw err;
      }
    },
    [uploadFileDetailed]
  );
};

export const useItemAttachments = (workItemId?: string | null) => {
  return useQuery({
    queryKey: ['work-items', workItemId, 'attachments'],
    queryFn: () => (workItemId ? workItemApi.attachments.getWorkItemAttachments(workItemId) : Promise.resolve(null)),
    enabled: Boolean(workItemId),
    staleTime: 30_000,
  });
};

