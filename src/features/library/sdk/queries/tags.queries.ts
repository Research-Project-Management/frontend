'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { sdkNotify as toast } from '@/features/library/sdk/ports';
import { TagsService } from '../clients/tags.client';
import {
  itemKeys,
  tagKeys,
  normalizeSpaceId,
  waitForBootstrapCache,
} from '@/features/library/sdk/query-keys';

export { tagKeys };


export function useTags(spaceId?: string, options?: { enabled?: boolean }) {
  const queryClient = useQueryClient();
  const effectiveSpaceId = normalizeSpaceId(spaceId);

  const tagsQuery = useQuery({
    queryKey: tagKeys.list(effectiveSpaceId),
    queryFn: async ({ client, queryKey }) => {
      const seeded = await waitForBootstrapCache<Awaited<ReturnType<typeof TagsService.list>>>(
        client,
        effectiveSpaceId,
        queryKey,
      );
      if (seeded !== undefined) return seeded;
      return TagsService.list(effectiveSpaceId);
    },
    enabled: options?.enabled ?? true,
    staleTime: 30_000,
  });

  const createMutation = useMutation({
    mutationFn: ({
      name,
      color,
      type,
      shortcut,
    }: {
      name: string;
      color?: string;
      type?: string;
      shortcut?: number | null;
    }) => TagsService.create(effectiveSpaceId, name, color, type, shortcut),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: tagKeys.list(effectiveSpaceId) });
      toast.success('Tag created', { id: 'tag-mutation' });
    },
    onError: (err: Error) => {
      toast.error('Failed to create tag', {
        description: err.message || 'Please check the name and try again.',
        id: 'tag-mutation',
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      tagId,
      data,
    }: {
      tagId: string;
      data: { name?: string; color?: string; type?: string; shortcut?: number | null };
    }) => TagsService.update(effectiveSpaceId, tagId, data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: tagKeys.list(effectiveSpaceId) });
      void queryClient.invalidateQueries({ queryKey: itemKeys.all(effectiveSpaceId) });
      toast.success('Tag updated', { id: 'tag-mutation' });
    },
    onError: (err: Error) => {
      toast.error('Failed to update tag', {
        description: err.message || 'Please try again.',
        id: 'tag-mutation',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (tagId: string) => TagsService.delete(effectiveSpaceId, tagId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: tagKeys.list(effectiveSpaceId) });
      void queryClient.invalidateQueries({ queryKey: itemKeys.all(effectiveSpaceId) });
      toast.success('Tag deleted', { id: 'tag-mutation' });
    },
    onError: (err: Error) => {
      toast.error('Failed to delete tag', {
        description: err.message || 'Please try again.',
        id: 'tag-mutation',
      });
    },
  });

  const deleteAutomaticMutation = useMutation({
    mutationFn: () => TagsService.deleteAutomatic(effectiveSpaceId),
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: tagKeys.list(effectiveSpaceId) });
      void queryClient.invalidateQueries({ queryKey: itemKeys.all(effectiveSpaceId) });
      const count = data?.count ?? 0;
      if (count === 0) {
        toast.info('No automatic tags to remove', { id: 'tag-mutation' });
      } else {
        toast.success(`Removed ${count} automatic tag${count === 1 ? '' : 's'}`, {
          id: 'tag-mutation',
        });
      }
    },
    onError: (err: Error) => {
      toast.error('Failed to delete automatic tags', {
        description: err.message || 'Please try again.',
        id: 'tag-mutation',
      });
    },
  });

  const splitMutation = useMutation({
    mutationFn: ({ tagId, parts }: { tagId: string; parts: string[] }) =>
      TagsService.split(effectiveSpaceId, tagId, parts),
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: tagKeys.list(effectiveSpaceId) });
      void queryClient.invalidateQueries({ queryKey: itemKeys.all(effectiveSpaceId) });
      const count = data?.count ?? data?.tags?.length ?? 0;
      if (count < 2) {
        toast.info('Tag was not split', {
          description: 'Choose at least two distinct tag names.',
          id: 'tag-mutation',
        });
      } else {
        toast.success(`Split into ${count} tags`, { id: 'tag-mutation' });
      }
    },
    onError: (err: Error) => {
      toast.error('Failed to split tag', {
        description: err.message || 'Please try again.',
        id: 'tag-mutation',
      });
    },
  });

  return {
    tags: tagsQuery.data || [],
    isLoading: tagsQuery.isLoading,
    isError: tagsQuery.isError,
    error: tagsQuery.error,
    refetch: tagsQuery.refetch,
    createTag: createMutation.mutateAsync,
    isCreating: createMutation.isPending,
    updateTag: updateMutation.mutateAsync,
    isUpdating: updateMutation.isPending,
    deleteTag: deleteMutation.mutateAsync,
    isDeleting: deleteMutation.isPending,
    deleteAutomaticTags: deleteAutomaticMutation.mutateAsync,
    isDeletingAutomatic: deleteAutomaticMutation.isPending,
    splitTag: splitMutation.mutateAsync,
  };
}

// ── Notes Query Hooks ────────────────────────────────────────────────────────
