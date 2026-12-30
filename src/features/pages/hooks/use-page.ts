import { useCallback, useRef } from 'react';
import { useQuery, useMutation, useQueryClient, queryOptions } from '@tanstack/react-query';
import { PageService } from '../services/page.service';
import type { CreatePageInput, PageStatus } from '../types/page.types';
import { toast } from 'sonner';

export const pageKeys = {
  all: ['pages'] as const,
  space: (spaceId: string, status?: string, search?: string) =>
    [...pageKeys.all, 'space', spaceId, { status, search }] as const,
  trash: (spaceId: string) => [...pageKeys.all, 'trash', spaceId] as const,
  stars: (spaceId: string) => [...pageKeys.all, 'stars', spaceId] as const,
  pins: (spaceId: string) => [...pageKeys.all, 'pins', spaceId] as const,
  reviewOverview: (spaceId: string) =>
    [...pageKeys.all, 'review-overview', spaceId] as const,
  // Detail queries are owned by the editor and are scoped as
  // ['pages', 'detail', spaceId, pageId]. Keep this as a prefix so mutations
  // from the Writing catalog invalidate every scoped detail cache reliably.
  detail: () => [...pageKeys.all, 'detail'] as const,
};

export const pageStarsQueryOptions = (spaceId: string) =>
  queryOptions({
    queryKey: pageKeys.stars(spaceId),
    queryFn: () => PageService.getStarredIds(spaceId),
    enabled: Boolean(spaceId),
    staleTime: 30_000,
  });

export const pagePinsQueryOptions = (spaceId: string) =>
  queryOptions({
    queryKey: pageKeys.pins(spaceId),
    queryFn: () => PageService.getPinnedIds(spaceId),
    enabled: Boolean(spaceId),
    staleTime: 30_000,
  });

export const pageReviewOverviewQueryOptions = (
  spaceId: string,
  enabled = true,
) =>
  queryOptions({
    queryKey: pageKeys.reviewOverview(spaceId),
    queryFn: () => PageService.getReviewOverview(spaceId),
    enabled: Boolean(spaceId) && enabled,
    staleTime: 30_000,
  });

export const pagesQueryOptions = (
  spaceId: string,
  status?: string,
  search?: string,
) =>
  queryOptions({
    queryKey: pageKeys.space(spaceId, status, search),
    queryFn: () => PageService.list(spaceId, status, search),
    enabled: Boolean(spaceId),
    staleTime: 30_000,
  });

export const trashPagesQueryOptions = (spaceId: string, enabled = true) =>
  queryOptions({
    queryKey: pageKeys.trash(spaceId),
    queryFn: () => PageService.getTrash(spaceId),
    enabled: Boolean(spaceId) && enabled,
    staleTime: 15_000,
  });

export const usePages = (
  spaceId: string,
  status?: string,
  search?: string,
) => useQuery(pagesQueryOptions(spaceId, status, search));

export const usePageActions = () => {
  const queryClient = useQueryClient();
  const preArchiveStatusRef = useRef<Map<string, Exclude<PageStatus, 'archived'>>>(new Map());

  const rememberPreArchiveStatus = useCallback((pageId: string, status?: PageStatus) => {
    if (status === 'ready' || status === 'draft') {
      preArchiveStatusRef.current.set(pageId, status);
    }
  }, []);

  const consumeRestoreStatus = useCallback((pageId: string): Exclude<PageStatus, 'archived'> => {
    const prev = preArchiveStatusRef.current.get(pageId);
    preArchiveStatusRef.current.delete(pageId);
    return prev ?? 'draft';
  }, []);
  const invalidatePageLists = () => {
    void queryClient.invalidateQueries({ queryKey: [...pageKeys.all, 'space'] });
    void queryClient.invalidateQueries({ queryKey: [...pageKeys.all, 'trash'] });
    void queryClient.invalidateQueries({ queryKey: pageKeys.detail() });
  };

  const createPage = useMutation({
    mutationFn: (input: CreatePageInput) => PageService.create(input),
    onSuccess: () => {
      invalidatePageLists();
    },
    onError: (error: Error) => toast.error(error.message || 'Failed to create page', { id: 'page-action' }),
  });

  const deletePage = useMutation({
    mutationFn: (pageId: string) => PageService.delete(pageId),
    onSuccess: () => {
      invalidatePageLists();
      toast.success('Page moved to trash', { id: 'page-action' });
    },
    onError: (error: Error) => toast.error(error.message || 'Failed to delete page', { id: 'page-action' }),
  });

  const restorePage = useMutation({
    mutationFn: (pageId: string) => PageService.restore(pageId),
    onSuccess: () => {
      invalidatePageLists();
      toast.success('Page restored', { id: 'page-action' });
    },
    onError: (error: Error) => toast.error(error.message || 'Failed to restore page', { id: 'page-action' }),
  });

  const purgePage = useMutation({
    mutationFn: (pageId: string) => PageService.purge(pageId),
    onSuccess: () => {
      invalidatePageLists();
      toast.success('Page permanently deleted', { id: 'page-action' });
    },
    onError: (error: Error) =>
      toast.error(error.message || 'Failed to permanently delete page', { id: 'page-action' }),
  });

  const duplicatePage = useMutation({
    mutationFn: (pageId: string) => PageService.duplicate(pageId),
    onSuccess: () => {
      invalidatePageLists();
    },
    onError: (error: Error) => toast.error(error.message || 'Failed to duplicate page', { id: 'page-action' }),
  });

  const updateStatus = useMutation({
    mutationFn: ({ pageId, status }: { pageId: string; status: PageStatus }) =>
      PageService.update(pageId, { status }),
    onSuccess: (_data, variables) => {
      invalidatePageLists();
      void queryClient.invalidateQueries({ queryKey: pageKeys.detail() });
      toast.success(variables.status === 'archived' ? 'Page archived' : 'Page restored', {
        id: 'page-action',
      });
    },
    onError: (error: Error) => toast.error(error.message || 'Failed to update page status', { id: 'page-action' }),
  });

  const savePage = useMutation({
    mutationFn: async ({
      pageId,
      spaceId,
      title,
      status,
      description,
      labelIds,
    }: {
      pageId: string;
      spaceId?: string;
      title: string;
      status: PageStatus;
      description: string;
      labelIds?: string[];
    }) => {
      const updated = await PageService.update(pageId, { title, status, description });
      if (spaceId && labelIds) {
        await PageService.replaceLabels(spaceId, pageId, labelIds);
      }
      return updated;
    },
    onSettled: (_data, _error, variables) => {
      invalidatePageLists();
      void queryClient.invalidateQueries({ queryKey: pageKeys.detail() });
    },
    onError: (error: Error) =>
      toast.error(error.message || 'Failed to update page', { id: 'page-action' }),
  });

  const toggleStar = useMutation({
    mutationFn: ({
      spaceId,
      pageId,
      isStarred,
    }: {
      spaceId: string;
      pageId: string;
      isStarred: boolean;
    }) => PageService.setStar(spaceId, pageId, isStarred),
    onMutate: async ({ spaceId, pageId, isStarred }) => {
      const key = pageKeys.stars(spaceId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<string[]>(key) ?? [];
      const next = isStarred
        ? Array.from(new Set([pageId, ...previous]))
        : previous.filter((id) => id !== pageId);
      queryClient.setQueryData(key, next);
      return { key, previous };
    },
    onError: (error: Error, _vars, context) => {
      if (context?.key) queryClient.setQueryData(context.key, context.previous);
      toast.error(error.message || 'Failed to update star', { id: 'page-action' });
    },
    onSettled: (_data, _err, variables) => {
      void queryClient.invalidateQueries({ queryKey: pageKeys.stars(variables.spaceId) });
    },
  });

  const togglePin = useMutation({
    mutationFn: ({ spaceId, pageId, isPinned }: { spaceId: string; pageId: string; isPinned: boolean }) =>
      PageService.setPin(spaceId, pageId, isPinned),
    onMutate: async ({ spaceId, pageId, isPinned }) => {
      const key = pageKeys.pins(spaceId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<string[]>(key) ?? [];
      const next = isPinned
        ? Array.from(new Set([pageId, ...previous]))
        : previous.filter((id) => id !== pageId);
      queryClient.setQueryData(key, next);
      return { key, previous };
    },
    onError: (error: Error, _vars, context) => {
      if (context?.key) queryClient.setQueryData(context.key, context.previous);
      toast.error(error.message || 'Failed to update pin', { id: 'page-action' });
    },
    onSettled: (_data, _err, variables) => {
      void queryClient.invalidateQueries({ queryKey: pageKeys.pins(variables.spaceId) });
    },
  });

  const toggleArchive = useCallback(
    (pageId: string, currentStatus?: PageStatus) => {
      const isArchived = currentStatus === 'archived';
      if (!isArchived) {
        rememberPreArchiveStatus(pageId, currentStatus);
      }
      updateStatus.mutate({
        pageId,
        status: isArchived ? consumeRestoreStatus(pageId) : 'archived',
      });
    },
    [rememberPreArchiveStatus, consumeRestoreStatus, updateStatus],
  );

  return {
    createPage,
    deletePage,
    restorePage,
    purgePage,
    duplicatePage,
    updateStatus,
    savePage,
    toggleStar,
    togglePin,
    rememberPreArchiveStatus,
    consumeRestoreStatus,
    toggleArchive,
  };
};
