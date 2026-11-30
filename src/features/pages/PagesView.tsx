'use client';

import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import dynamic from 'next/dynamic';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PanelLeft, X } from 'lucide-react';
import { toast } from 'sonner';
import { logger } from '@/shared/lib/logger';
import { PageService } from './services/page.service';
import {
  pagesQueryOptions,
  trashPagesQueryOptions,
  usePageActions,
  pageKeys,
} from './hooks/use-page';
import { usePagesWorkspace } from './hooks/use-pages-workspace';
import { Topbar } from './components/layout/Topbar';
import { PagesSidebar, type PagesFilterTab } from './components/layout/PagesSidebar';
import { PagesEmptyState } from './components/layout/PagesEmptyState';
import { GridView } from './components/views/GridView';
import { ListView } from './components/views/ListView';
import { TrashView } from './components/views/TrashView';
import type { Page, PagesViewMode } from './types/page.types';
import { buildPageEditorHref } from './utils/page-url';
import {
  useProjectLabels,
  useLabels,
  useCreateProjectLabel,
  useCreateLabel,
} from '@/features/projects/project-id/settings/hooks/use-label';
import { PageLayout, PageContent } from '@/shared/components/layout/PageLayout';
import {
  WorkspaceCardGridSkeleton,
  WorkspaceRowListSkeleton,
  WorkspaceViewTransition,
} from '@/shared/components/layout/WorkspaceSkeleton';
import { PlaneErrorState } from '@/shared/components/ui/PlaneErrorState';
import { useIsTablet } from '@/shared/hooks/use-media-query';
import { cn } from '@/shared/lib/utils';

const CreateModal = dynamic(
  () => import('./components/modals/CreateModal').then((m) => m.CreateModal),
  { ssr: false }
);
const EditModal = dynamic(
  () => import('./components/modals/EditModal').then((m) => m.EditModal),
  { ssr: false }
);
const TemplateGalleryModal = dynamic(
  () => import('@/features/editor').then((m) => m.TemplateGalleryModal),
  { ssr: false },
);
const ImportDocumentModal = dynamic(
  () => import('./components/modals/ImportDocumentModal').then((m) => m.ImportDocumentModal),
  { ssr: false }
);
const ImportGithubModal = dynamic(
  () => import('./components/modals/ImportGithubModal').then((m) => m.ImportGithubModal),
  { ssr: false }
);

const FILTER_VIEW_LABELS: Record<PagesFilterTab, string> = {
  all: 'All pages',
  archived: 'Archived',
  uncategorized: 'Uncategorized',
  trash: 'Trash',
};

export function PagesView({ spaceId: propSpaceId }: { spaceId?: string } = {}) {
  const [viewMode, setViewMode] = useState<PagesViewMode>('grid');
  const [activeFilter, setActiveFilter] = useState<PagesFilterTab>('all');
  const isTablet = useIsTablet();
  const {
    router,
    spaceId,
    isProjectMode,
    mounted,
    isSidebarVisible,
    handleToggleSidebar,
  } = usePagesWorkspace(propSpaceId);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingPage, setEditingPage] = useState<Page | null>(null);
  const [isTemplatePickerOpen, setIsTemplatePickerOpen] = useState(false);
  const [templatePickerCategory, setTemplatePickerCategory] = useState<string>('all');
  const [isImportDocModalOpen, setIsImportDocModalOpen] = useState(false);
  const [importDocFormat, setImportDocFormat] = useState<'docx' | 'md'>('docx');
  const [isImportGithubOpen, setIsImportGithubOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [templateType, setTemplateType] = useState<'blank' | 'example'>('blank');
  const [selectedLabelIds, setSelectedLabelIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  const isTrashTab = activeFilter === 'trash';
  const effectiveSpaceId = spaceId || 'personal';

  const {
    data: pages = [],
    isLoading: isPagesLoading,
    isError: isPagesError,
    error: pagesError,
  } = useQuery(pagesQueryOptions(effectiveSpaceId));

  const {
    data: trashPages = [],
    isLoading: isTrashLoading,
    isError: isTrashError,
    error: trashError,
  } = useQuery(trashPagesQueryOptions(effectiveSpaceId, isTrashTab));

  const isLoading = isTrashTab ? isTrashLoading : isPagesLoading;
  const isError = isTrashTab ? isTrashError : isPagesError;
  const error = isTrashTab ? trashError : pagesError;

  const { data: projectScopedLabels = [] } = useProjectLabels(spaceId, 'page');
  const { data: personalScopedLabels = [] } = useLabels('page', spaceId || undefined);
  const spaceLabels = spaceId ? projectScopedLabels : personalScopedLabels;

  const createProjectLabelMutation = useCreateProjectLabel(spaceId);
  const createGlobalLabelMutation = useCreateLabel();

  const handleCreateSidebarLabel = async (input: { name: string; color: string }) => {
    if (spaceId) {
      return await createProjectLabelMutation.mutateAsync({
        name: input.name,
        color: input.color,
        type: 'page',
      });
    }
    return await createGlobalLabelMutation.mutateAsync({
      name: input.name,
      color: input.color,
      type: 'page',
    });
  };

  const availableLabels = useMemo(() => {
    const map = new Map<string, { id: string; name: string; color?: string }>();
    for (const sl of spaceLabels) {
      if (sl?.id && sl?.name) {
        map.set(sl.id, { id: sl.id, name: sl.name, ...(sl.color ? { color: sl.color } : {}) });
      }
    }
    for (const page of pages) {
      for (const l of page.labels ?? []) {
        if (typeof l === 'object' && l?.id && l?.name && !map.has(l.id)) {
          map.set(l.id, { id: l.id, name: l.name, ...(l.color ? { color: l.color } : {}) });
        }
      }
    }
    return Array.from(map.values());
  }, [pages, spaceLabels]);

  const selectedLabels = useMemo(
    () => availableLabels.filter((l) => selectedLabelIds.includes(l.id)),
    [availableLabels, selectedLabelIds]
  );

  const handleSelectSidebarLabel = (labelId: string) => {
    setSelectedLabelIds((prev) =>
      prev.length === 1 && prev[0] === labelId ? [] : [labelId]
    );
  };

  const handleSelectTopbarLabels = (ids: string[]) => {
    if (ids.length > 0 && (activeFilter === 'uncategorized' || activeFilter === 'trash')) {
      setActiveFilter('all');
    }
    setSelectedLabelIds(ids);
  };

  const filteredPages = useMemo(() => {
    const matchesSearch = (page: Page, q: string) => {
      if (page.title?.toLowerCase().includes(q)) return true;
      return (
        page.labels?.some((label) => {
          const name = typeof label === 'string' ? label : label?.name;
          return name?.toLowerCase().includes(q);
        }) ?? false
      );
    };

    if (isTrashTab) {
      if (!searchQuery.trim()) return trashPages;
      const q = searchQuery.toLowerCase().trim();
      return trashPages.filter((page) => matchesSearch(page, q));
    }

    let result = pages;

    // 1. Space view filter (Active vs Archived vs Uncategorized)
    if (activeFilter === 'archived') {
      result = result.filter((page) => page.status === 'archived');
    } else {
      result = result.filter((page) => page.status !== 'archived');
      if (activeFilter === 'uncategorized') {
        result = result.filter(
          (page) => !Array.isArray(page.labels) || page.labels.length === 0
        );
      }
    }

    // 2. Label filter
    if (selectedLabelIds.length > 0) {
      result = result.filter((page) =>
        page.labels?.some((label) => {
          const lid = typeof label === 'string' ? label : label?.id || label?.name;
          return lid ? selectedLabelIds.includes(lid) : false;
        }),
      );
    }

    // 3. Search query filter (title + label name)
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter((page) => matchesSearch(page, q));
    }

    return result;
  }, [isTrashTab, trashPages, pages, activeFilter, selectedLabelIds, searchQuery]);

  const { createPage } = usePageActions();

  const handleCreate = async () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;

    try {
      const data = await createPage.mutateAsync({
        spaceId: effectiveSpaceId,
        title: trimmedTitle,
        status: 'draft',
        labelIds: [],
        templateType,
      });
      setIsCreateModalOpen(false);
      setTitle('');
      setTemplateType('blank');
      const targetUrl = buildPageEditorHref(
        {
          id: data.page.id,
          projectId: effectiveSpaceId,
          mainFile: data.mainFile ?? undefined,
          mainFileId: data.mainFileId,
        },
        spaceId || null,
      );
      router.push(targetUrl);
    } catch (err) {
      logger.error('[PagesView] Action failed', err);
    }
  };

  const queryClient = useQueryClient();
  const handleImportZip = async (file: File) => {
    const toastId = toast.loading(`Importing ${file.name}...`);
    try {
      const result = await PageService.importZip(effectiveSpaceId, file);
      await queryClient.invalidateQueries({ queryKey: pageKeys.all });
      toast.success('Archive imported', { id: toastId });
      const newId = result?.pageId || result?.rootDocId;
      if (newId) {
        router.push(
          buildPageEditorHref(newId, {
            spaceKind: isProjectMode ? 'project' : 'personal',
            projectId: isProjectMode ? spaceId : null,
          }),
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Import failed', { id: toastId });
    }
  };

  const sidebarElement = (
    <PagesSidebar
      isPersonal={!isProjectMode}
      activeFilter={activeFilter}
      onSelectFilter={setActiveFilter}
      labels={availableLabels}
      selectedLabelIds={selectedLabelIds}
      onToggleLabel={handleSelectSidebarLabel}
      onClearLabels={() => setSelectedLabelIds([])}
      onCreateLabel={handleCreateSidebarLabel}
      isCreatingLabel={
        createProjectLabelMutation.isPending || createGlobalLabelMutation.isPending
      }
      onToggleCollapse={() => handleToggleSidebar(false)}
    />
  );

  return (
    <div className="relative flex h-full min-h-0 min-w-0 w-full bg-canvas">
      {/* Tablet/Mobile Overlay Drawer & Backdrop (portaled together so backdrop never blurs/blocks sidebar) */}
      {isTablet &&
        mounted &&
        isSidebarVisible &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <button
              type="button"
              aria-label="Close pages sidebar"
              className="fixed inset-0 z-40 bg-black/50 cursor-pointer animate-in fade-in duration-150"
              onClick={() => handleToggleSidebar(false)}
            />
            <aside
              aria-label="Pages sidebar"
              className="fixed inset-y-0 left-0 z-50 h-full w-60 max-w-[calc(100vw-3rem)] border-r border-border bg-background shadow-raised-200 flex flex-col overflow-hidden animate-in slide-in-from-left duration-200 ease-out"
            >
              {sidebarElement}
            </aside>
          </>,
          document.body
        )}

      {/* Desktop Inline Collapsible Left Sidebar */}
      {!isTablet && (
        <aside
          aria-label="Pages sidebar"
          className={cn(
            'relative h-full overflow-hidden transition-[width] duration-200 ease-out bg-transparent shrink-0',
            isSidebarVisible
              ? 'w-60 border-r border-border'
              : 'w-0 border-r-0 pointer-events-none'
          )}
        >
          <div className="h-full w-60 bg-transparent">{sidebarElement}</div>
        </aside>
      )}

      {/* Main Content Area */}
      <div
        className="flex-1 min-w-0 flex flex-col h-full bg-canvas relative min-h-0"
        style={
          {
            '--header-offset': !isSidebarVisible || isTablet ? '42px' : '0px',
          } as React.CSSProperties
        }
      >
        {(!isSidebarVisible || isTablet) && (
          <div className="absolute top-2 left-2 z-20">
            <button
              type="button"
              onClick={() => handleToggleSidebar(true)}
              aria-label="Open pages sidebar"
              title="Open pages sidebar"
              className="relative flex size-7 items-center justify-center rounded-md text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden"
            >
              <PanelLeft className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
            </button>
          </div>
        )}

        <PageLayout className="bg-canvas">
          <Topbar
            viewMode={viewMode}
            setViewMode={setViewMode}
            activeFilter={activeFilter}
            activeViewLabel={
              activeFilter === 'all' && !isProjectMode
                ? 'My pages'
                : FILTER_VIEW_LABELS[activeFilter]
            }
            onCreateClick={(template) => {
              setTemplateType(template ?? 'blank');
              setIsCreateModalOpen(true);
            }}
            onImportZip={handleImportZip}
            onOpenImportDoc={(fmt) => {
              setImportDocFormat(fmt);
              setIsImportDocModalOpen(true);
            }}
            onOpenImportGithub={() => setIsImportGithubOpen(true)}
            onOpenTemplates={(category) => {
              setTemplatePickerCategory(category);
              setIsTemplatePickerOpen(true);
            }}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            labels={availableLabels}
            selectedLabelIds={selectedLabelIds}
            onSelectLabelIds={handleSelectTopbarLabels}
          />

          {(selectedLabels.length >= 2 || (selectedLabels.length === 1 && activeFilter === 'archived')) && (
            <div className="flex items-center flex-wrap gap-1.5 px-3 sm:px-4 py-1.5 border-b border-border bg-transparent shrink-0">
              {selectedLabels.map((label) => (
                <span
                  key={label.id}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 h-6 rounded-md bg-muted/20 hover:bg-muted/40 border border-border text-11 font-medium text-foreground shrink-0 select-none"
                >
                  <span
                    className="size-2 rounded-full shrink-0"
                    style={{ backgroundColor: label.color || 'var(--primary)' }}
                  />
                  <span className="truncate max-w-40 font-medium">{label.name}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedLabelIds((prev) => prev.filter((id) => id !== label.id))
                    }
                    className="text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer rounded-md p-0.5 transition-colors"
                    aria-label={`Remove ${label.name} filter`}
                  >
                    <X className="size-3 shrink-0" />
                  </button>
                </span>
              ))}
              <button
                type="button"
                onClick={() => setSelectedLabelIds([])}
                className="text-11 font-medium text-muted-foreground hover:text-foreground px-1.5 py-0.5 rounded-md hover:bg-muted/60 cursor-pointer transition-colors"
              >
                Clear all
              </button>
            </div>
          )}

          <PageContent maxWidth="full" noPadding className="pb-8">
            {isLoading ? (
              viewMode === 'grid' ? (
                <div className="p-4 sm:p-6 pb-12 w-full">
                  <WorkspaceCardGridSkeleton variant="pages" count={8} />
                </div>
              ) : (
                <WorkspaceRowListSkeleton variant="pages" rows={8} />
              )
            ) : isError ? (
              <PlaneErrorState
                title="Unable to load pages"
                description="An issue occurred while loading pages. Please try again."
                error={error}
              />
            ) : filteredPages.length === 0 ? (
              <PagesEmptyState
                searchQuery={searchQuery}
                onClearSearch={() => setSearchQuery('')}
                variant={
                  isTrashTab
                    ? 'trash'
                    : activeFilter === 'archived'
                      ? 'archive'
                      : undefined
                }
                labelName={
                  selectedLabels.length === 1
                    ? selectedLabels[0].name
                    : selectedLabels.length > 1
                      ? `${selectedLabels.length} labels`
                      : activeFilter === 'uncategorized'
                        ? 'Uncategorized'
                        : undefined
                }
                onClearFilter={() => {
                  setSelectedLabelIds([]);
                  if (activeFilter === 'uncategorized') setActiveFilter('all');
                }}
              />
            ) : isTrashTab ? (
              <WorkspaceViewTransition>
                <TrashView pages={filteredPages} />
              </WorkspaceViewTransition>
            ) : viewMode === 'grid' ? (
              <WorkspaceViewTransition>
                <GridView pages={filteredPages} onEdit={setEditingPage} />
              </WorkspaceViewTransition>
            ) : (
              <WorkspaceViewTransition>
                <ListView pages={filteredPages} onEdit={setEditingPage} />
              </WorkspaceViewTransition>
            )}
          </PageContent>

          {isCreateModalOpen && (
            <CreateModal
              isOpen={isCreateModalOpen}
              setIsOpen={setIsCreateModalOpen}
              title={title}
              setTitle={setTitle}
              handleCreate={handleCreate}
              isCreating={createPage.isPending}
              templateType={templateType}
            />
          )}

          {editingPage && (
            <EditModal
              isOpen={!!editingPage}
              setIsOpen={(open) => {
                if (!open) setEditingPage(null);
              }}
              page={editingPage}
              spaceId={effectiveSpaceId}
              labels={availableLabels}
            />
          )}

          {isTemplatePickerOpen && (
            <TemplateGalleryModal
              open={isTemplatePickerOpen}
              onOpenChange={setIsTemplatePickerOpen}
              spaceId={effectiveSpaceId}
              initialCategory={templatePickerCategory}
            />
          )}

          {isImportDocModalOpen && (
            <ImportDocumentModal
              isOpen={isImportDocModalOpen}
              setIsOpen={setIsImportDocModalOpen}
              spaceId={effectiveSpaceId}
              initialFormat={importDocFormat}
            />
          )}

          {isImportGithubOpen && (
            <ImportGithubModal
              isOpen={isImportGithubOpen}
              setIsOpen={setIsImportGithubOpen}
              spaceId={effectiveSpaceId}
            />
          )}
        </PageLayout>
      </div>
    </div>
  );
}

export default PagesView;
