/**
 * useTemplateGallery.ts
 *
 * State and actions for browsing, previewing, and instantiating LaTeX templates.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  usePageStore,
  useSettingsStore,
  resolveEditorScopeFromState,
  PERSONAL_SPACE_PARAM,
} from '@/features/editor/core';
import {
  templatesApi,
  type TemplateCategory,
  type TemplateFileItem,
  type TemplateSummary,
} from '@/features/editor/sdk/pages/templates.client';

export type GalleryCategoryFilter = 'all' | TemplateCategory;

export interface UseTemplateGalleryOptions {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  spaceId?: string;
  initialCategory?: string;
}

interface GalleryCommand {
  id: string;
  loadingMsg?: string;
  successMsg: string;
  errorMsg: string;
  run: () => Promise<void>;
}

const QUERY_ROOT = 'page-templates';
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(v?: string | null): v is string {
  return Boolean(v && UUID_RE.test(v));
}

export function useTemplateGallery(opts: UseTemplateGalleryOptions = {}) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const storeOpen = useSettingsStore((s) => s.isTemplateModalOpen);
  const setStoreOpen = useSettingsStore((s) => s.setIsTemplateModalOpen);

  const isControlled = opts.open !== undefined;
  const open = isControlled ? Boolean(opts.open) : storeOpen;
  const setOpen = useCallback(
    (next: boolean) => {
      if (opts.onOpenChange) opts.onOpenChange(next);
      else setStoreOpen(next);
    },
    [opts, setStoreOpen],
  );

  const storeSpaceId = usePageStore((s) => resolveEditorScopeFromState(s).spaceId);
  const spaceId = opts.spaceId || storeSpaceId || PERSONAL_SPACE_PARAM;
  const validSpaceUuid = isUuid(spaceId) ? spaceId : undefined;

  const [category, setCategory] = useState<GalleryCategoryFilter>(
    (opts.initialCategory as GalleryCategoryFilter) || 'all',
  );
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [customTitle, setCustomTitle] = useState<{ templateId: string; value: string } | null>(
    null,
  );
  const [previewPath, setPreviewPath] = useState<string>('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open && opts.initialCategory) {
      setCategory(opts.initialCategory as GalleryCategoryFilter);
    }
  }, [open, opts.initialCategory]);

  const { data: items = [], isLoading: loadingList } = useQuery({
    queryKey: [QUERY_ROOT, 'list', category, search, validSpaceUuid],
    queryFn: () =>
      templatesApi.list({
        category: category === 'all' ? undefined : category,
        search: search.trim() || undefined,
        spaceId: validSpaceUuid,
      }),
    enabled: open,
    staleTime: 2 * 60_000,
  });

  const selected: TemplateSummary | null = useMemo(() => {
    if (items.length === 0) return null;
    if (selectedId) {
      const hit = items.find((t) => t.id === selectedId);
      if (hit) return hit;
    }
    return items[0];
  }, [items, selectedId]);

  const { data: detail, isLoading: loadingDetail } = useQuery({
    queryKey: [QUERY_ROOT, 'detail', selected?.id, validSpaceUuid],
    queryFn: () => templatesApi.getById(selected!.id, validSpaceUuid),
    enabled: Boolean(open && selected?.id),
    staleTime: 5 * 60_000,
  });

  const pageTitle =
    selected && customTitle?.templateId === selected.id
      ? customTitle.value
      : (selected?.name ?? '');

  const setPageTitle = useCallback(
    (value: string) => {
      if (!selected) return;
      setCustomTitle({ templateId: selected.id, value });
    },
    [selected],
  );

  const files: TemplateFileItem[] = useMemo(
    () => detail?.files ?? [],
    [detail?.files],
  );

  useEffect(() => {
    if (!selected) {
      setPreviewPath('');
      return;
    }
    if (files.length === 0) {
      setPreviewPath(selected.mainFile);
      return;
    }
    if (!files.some((f) => f.path === previewPath)) {
      const mainHit =
        files.find((f) => f.path === selected.mainFile) ?? files[0];
      setPreviewPath(mainHit.path);
    }
  }, [selected, files, previewPath]);

  const activeFile: TemplateFileItem | null = useMemo(() => {
    if (files.length === 0) return null;
    return files.find((f) => f.path === previewPath) ?? files[0];
  }, [files, previewPath]);

  const runCmd = useCallback(async (cmd: GalleryCommand) => {
    setBusy(true);
    const toastId = cmd.loadingMsg ? toast.loading(cmd.loadingMsg) : cmd.id;
    try {
      await cmd.run();
      toast.success(cmd.successMsg, { id: toastId });
    } catch (err: unknown) {
      toast.error((err as Error)?.message || cmd.errorMsg, { id: toastId });
    } finally {
      setBusy(false);
    }
  }, []);

  const instantiate = useCallback(async () => {
    if (!selected || !spaceId) return;
    const resolvedTitle = pageTitle.trim() || selected.name;

    await runCmd({
      id: 'instantiate-template',
      loadingMsg: `Creating "${resolvedTitle}"…`,
      successMsg: `Created "${resolvedTitle}"`,
      errorMsg: 'Failed to create page from template',
      run: async () => {
        const res = await templatesApi.instantiate(spaceId, selected.id, {
          title: resolvedTitle,
        });
        await queryClient.invalidateQueries({ queryKey: ['pages'] });
        setCustomTitle(null);
        setOpen(false);
        const dest = res.isPersonal
          ? `/pages/${res.pageId}`
          : `/projects/${res.spaceId}/pages/${res.pageId}`;
        router.push(dest);
      },
    });
  }, [pageTitle, queryClient, router, runCmd, selected, setOpen, spaceId]);

  const deleteSelected = useCallback(async () => {
    if (!selected || !selected.isCustom) return;
    await runCmd({
      id: 'delete-template',
      loadingMsg: 'Removing template…',
      successMsg: 'Template deleted',
      errorMsg: 'Failed to delete template',
      run: async () => {
        await templatesApi.remove(selected.id);
        setSelectedId(null);
        await queryClient.invalidateQueries({ queryKey: [QUERY_ROOT] });
      },
    });
  }, [queryClient, runCmd, selected]);

  return {
    open,
    setOpen,
    category,
    setCategory,
    search,
    setSearch,
    items,
    selected,
    setSelectedId,
    pageTitle,
    setPageTitle,
    files,
    activeFile,
    setPreviewPath,
    loadingList,
    loadingDetail,
    busy,
    instantiate,
    deleteSelected,
  };
}
