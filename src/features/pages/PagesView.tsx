'use client';

import React, { Suspense, useCallback, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import dynamic from 'next/dynamic';
import { useQuery } from '@tanstack/react-query';
import { PanelLeft, X } from 'lucide-react';
import { logger } from '@/shared/lib/logger';
import {
  pagesQueryOptions,
  trashPagesQueryOptions,
  pagePinsQueryOptions,
  pageStarsQueryOptions,
  pageReviewOverviewQueryOptions,
  usePageActions,
} from './hooks/use-page';
import { usePagesSpace } from './hooks/use-pages-space';
import { getCanonicalPersonalSpaceId } from '@/shared/lib/space-scope';
import { Topbar } from './components/layout/Topbar';
import { TemplatesTopbar } from './components/layout/TemplatesTopbar';
import { PagesSidebar, type PagesFilterTab } from './components/layout/PagesSidebar';
import { PagesEmptyState } from './components/layout/PagesEmptyState';
import { ListView } from './components/views/ListView';
import { TrashView } from './components/views/TrashView';
import { TemplatesView } from './components/views/TemplatesView';
import type { Page } from './types/page.types';
import type { TemplateCategory } from '@/features/editor/sdk/pages/templates.client';
import { buildPageEditorHref } from './utils/page-url';
import {
  useProjectLabels,
  useLabels,
} from '@/features/projects/project-id/settings/hooks/use-label';
import { PageLayout, PageContent } from '@/shared/components/layout/PageLayout';
import {
  WorkspaceRowListSkeleton,
  WorkspaceViewTransition,
} from '@/shared/components/layout/WorkspaceSkeleton';
import { ErrorState } from '@/shared/components/ui/ErrorState';
import { useIsTablet } from '@/shared/hooks/use-media-query';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/components/ui/button';
import { isApiError } from '@/shared/types/api.types';

const CreateModal = dynamic(
  () => import('./components/modals/CreateModal').then((m) => m.CreateModal),
  { ssr: false }
);
const EditModal = dynamic(
  () => import('./components/modals/EditModal').then((m) => m.EditModal),
  { ssr: false }
);
const PublishTemplateModal = dynamic(
  () => import('./components/modals/PublishTemplateModal').then((m) => m.PublishTemplateModal),
  { ssr: false }
);
const ImportDocumentModal = dynamic(
  () => import('./components/modals/ImportDocumentModal').then((m) => m.ImportDocumentModal),
  { ssr: false }
);
const ImportGithubModal = dynamic(
  () => import('./components/modals/ImportGithubModal').then((m) => m.ImportGithubModal),
  { ssr: false }
);

interface HeaderOffsetStyle extends React.CSSProperties {
  '--header-offset': string;
}

const FILTER_VIEW_LABELS: Record<PagesFilterTab, string> = {
  all: 'Project writing',
  recent: 'Recent',
  starred: 'Starred',
  'needs-review': 'Needs review',
  templates: 'Templates',
  archived: 'Archived',
  trash: 'Trash',
};

function PagesViewContent({ spaceId: propSpaceId }: { spaceId?: string } = {}) {
  const isTablet = useIsTablet();
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  const {
    router,
    spaceId,
    isProjectMode,
    mounted,
    isSidebarVisible,
    handleToggleSidebar,
    activeFilter,
    setActiveFilter,
  } = usePagesSpace(propSpaceId, {
    onOpenCreate: () => setIsCreateModalOpen(true),
  });
  const [editingPage, setEditingPage] = useState<Page | null>(null);
  const [isPublishTemplateOpen, setIsPublishTemplateOpen] = useState(false);
  const [isImportDocModalOpen, setIsImportDocModalOpen] = useState(false);
  const [isImportGithubOpen, setIsImportGithubOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [selectedLabelIds, setSelectedLabelIds] = useState<string[]>([]);
  const [selectedTemplateCategories, setSelectedTemplateCategories] = useState<TemplateCategory[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  const isTrashTab = activeFilter === 'trash';
  const effectiveSpaceId = spaceId || getCanonicalPersonalSpaceId() || '';

  const {
    data: pages = [],
    isLoading: isPagesLoading,
    isError: isPagesError,
    error: pagesError,
    refetch: refetchPages,
  } = useQuery(pagesQueryOptions(effectiveSpaceId));

  const {
    data: trashPages = [],
    isLoading: isTrashLoading,
    isError: isTrashError,
    error: trashError,
    refetch: refetchTrash,
  } = useQuery(trashPagesQueryOptions(effectiveSpaceId));

  const { data: starredPageIds = [] } = useQuery(
    pageStarsQueryOptions(effectiveSpaceId),
  );
  const { data: pinnedPageIds = [] } = useQuery(
    pagePinsQueryOptions(effectiveSpaceId),
  );

  const { data: reviewOverview } = useQuery(
    pageReviewOverviewQueryOptions(effectiveSpaceId, isProjectMode),
  );

  const starredPageIdSet = useMemo(
    () => new Set(starredPageIds),
    [starredPageIds],
  );
  const pinnedPageIdSet = useMemo(
    () => new Set(pinnedPageIds),
    [pinnedPageIds],
  );

  const needsReviewPageIdSet = useMemo(
    () => new Set(reviewOverview?.needsReviewPageIds ?? []),
    [reviewOverview?.needsReviewPageIds],
  );

  const pinnedPages = useMemo(
    () =>
      pages
        .filter((p) => p.status !== 'archived' && pinnedPageIdSet.has(p.id))
        .slice(0, 5)
        .map((p) => ({
          id: p.id,
          title: p.title || 'Untitled',
          href: buildPageEditorHref(p, spaceId || null),
        })),
    [pages, pinnedPageIdSet, spaceId],
  );

  const isLoading = isTrashTab ? isTrashLoading : isPagesLoading;
  const isError = isTrashTab ? isTrashError : isPagesError;
  const error = isTrashTab ? trashError : pagesError;
  const isRateLimited = isApiError(error) && error.statusCode === 429;
  const hasCachedPages = !isTrashTab && pages.length > 0;
  const refetchCurrentView = isTrashTab ? refetchTrash : refetchPages;

  const { data: projectScopedLabels = [] } = useProjectLabels(spaceId, 'page');
  const { data: personalScopedLabels = [] } = useLabels('page', undefined, {
    enabled: !spaceId,
  });
  const spaceLabels = spaceId ? projectScopedLabels : personalScopedLabels;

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

  const selectedLabelIdSet = useMemo(
    () => new Set(selectedLabelIds),
    [selectedLabelIds],
  );

  const selectedLabels = useMemo(
    () => availableLabels.filter((l) => selectedLabelIdSet.has(l.id)),
    [availableLabels, selectedLabelIdSet]
  );

  const handleSelectTopbarLabels = (ids: string[]) => {
    if (ids.length > 0 && activeFilter === 'trash') {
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

    const q = searchQuery.toLowerCase().trim();
    const hasLabelFilter = selectedLabelIdSet.size > 0;

    const filtered = pages.filter((page) => {
      if (activeFilter === 'archived') {
        if (page.status !== 'archived') return false;
      } else if (page.status === 'archived') {
        return false;
      }
      if (activeFilter === 'starred' && !starredPageIdSet.has(page.id)) {
        return false;
      }
      if (
        activeFilter === 'needs-review' &&
        !needsReviewPageIdSet.has(page.id)
      ) {
        return false;
      }
      if (hasLabelFilter) {
        const hasMatch = page.labels?.some((label) => {
          const lid = typeof label === 'string' ? label : label?.id || label?.name;
          return lid ? selectedLabelIdSet.has(lid) : false;
        });
        if (!hasMatch) return false;
      }
      if (q && !matchesSearch(page, q)) return false;
      return true;
    });

    if (activeFilter === 'recent') {
      return [...filtered].sort((a, b) => {
        const ta = a.updatedAt ? Date.parse(a.updatedAt) : 0;
        const tb = b.updatedAt ? Date.parse(b.updatedAt) : 0;
        return tb - ta;
      });
    }

    return filtered;
  }, [
    isTrashTab,
    trashPages,
    pages,
    activeFilter,
    starredPageIdSet,
    needsReviewPageIdSet,
    selectedLabelIdSet,
    searchQuery,
  ]);

  const {
    createPage,
    toggleStar,
    togglePin,
    toggleArchive: handleToggleArchive,
  } = usePageActions();

  const handleToggleStar = useCallback(
    (pageId: string, isStarred: boolean) => {
      toggleStar.mutate({ spaceId: effectiveSpaceId, pageId, isStarred });
    },
    [toggleStar, effectiveSpaceId],
  );
  const handleTogglePin = useCallback(
    (pageId: string, isPinned: boolean) => {
      togglePin.mutate({ spaceId: effectiveSpaceId, pageId, isPinned });
    },
    [togglePin, effectiveSpaceId],
  );

  const handleCreate = async () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle || createPage.isPending) return;

    try {
      const data = await createPage.mutateAsync({
        spaceId: effectiveSpaceId,
        title: trimmedTitle,
        status: 'draft',
        labelIds: [],
      });
      setIsCreateModalOpen(false);
      setTitle('');
      const targetUrl = buildPageEditorHref(
        {
          id: data.page.id,
          spaceId: spaceId || undefined,
          isPersonal: !isProjectMode,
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

  const sidebarElement = (
    <PagesSidebar
      spaceType={isProjectMode ? 'project' : 'personal'}
      activeFilter={activeFilter}
      onSelectFilter={setActiveFilter}
      selectedLabelIds={selectedLabelIds}
      onClearLabels={() => setSelectedLabelIds([])}
      onToggleCollapse={() => handleToggleSidebar(false)}
      pinnedPages={pinnedPages}
    />
  );

  const mainContentStyle: HeaderOffsetStyle = {
    '--header-offset': !isSidebarVisible || isTablet ? '42px' : '0px',
  };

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
              aria-label="Close writing sidebar"
              className="fixed inset-0 z-40 bg-black/50 cursor-pointer animate-in fade-in duration-150"
              onClick={() => handleToggleSidebar(false)}
            />
            <aside
              aria-label="Writing sidebar"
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
          aria-label="Writing sidebar"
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
        style={mainContentStyle}
      >
        {(!isSidebarVisible || isTablet) && (
          <div className="absolute top-2 left-2 z-20">
            <Button variant="ghost" size="icon"
              type="button"
              onClick={() => handleToggleSidebar(true)}
              aria-label="Open pages sidebar"
              title="Open pages sidebar"
              className="p-0 relative flex size-7 items-center justify-center rounded-md text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden"
            >
              <PanelLeft className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
            </Button>
          </div>
        )}

        <PageLayout className="bg-canvas">
          {activeFilter === 'templates' ? (
            <TemplatesTopbar
              onCreateTemplate={() => setIsPublishTemplateOpen(true)}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              selectedCategories={selectedTemplateCategories}
              onSelectCategories={setSelectedTemplateCategories}
            />
          ) : (
            <Topbar
              activeFilter={activeFilter}
              activeViewLabel={
                activeFilter === 'all' && !isProjectMode
                  ? 'My writing'
                  : FILTER_VIEW_LABELS[activeFilter]
              }
              onCreateClick={() => setIsCreateModalOpen(true)}
              onOpenTemplates={() => setActiveFilter('templates')}
              onOpenImportFile={() => setIsImportDocModalOpen(true)}
              onOpenImportGithub={() => setIsImportGithubOpen(true)}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              labels={availableLabels}
              selectedLabelIds={selectedLabelIds}
              onSelectLabelIds={handleSelectTopbarLabels}
            />
          )}

          {selectedLabels.length >= 2 && (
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
                  <Button variant="ghost" size="icon"
                    type="button"
                    onClick={() =>
                      setSelectedLabelIds((prev) => prev.filter((id) => id !== label.id))
                    }
                    className="size-auto text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer rounded-md p-0.5 transition-colors"
                    aria-label={`Remove ${label.name} filter`}
                  >
                    <X className="size-3 shrink-0" />
                  </Button>
                </span>
              ))}
              <Button variant="ghost" size="default"
                type="button"
                onClick={() => setSelectedLabelIds([])}
                className="h-auto text-11 font-medium text-muted-foreground hover:text-foreground px-1.5 py-0.5 rounded-md hover:bg-muted/60 cursor-pointer transition-colors"
              >
                Clear all
              </Button>
            </div>
          )}

          <PageContent maxWidth="full" noPadding className="pb-8">
            {isRateLimited && hasCachedPages && (
              <div className="mx-4 mb-3 flex items-center justify-between gap-3 rounded-md border border-border bg-muted/40 px-3 py-2 text-12 text-muted-foreground">
                <span>The server is busy. Showing the latest saved pages.</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 shrink-0 px-2 text-12"
                  onClick={() => void refetchCurrentView()}
                >
                  Try again
                </Button>
              </div>
            )}
            {activeFilter === 'templates' ? (
              <WorkspaceViewTransition>
                <TemplatesView
                  spaceId={effectiveSpaceId}
                  projectId={spaceId || null}
                  isProjectMode={isProjectMode}
                  searchQuery={searchQuery}
                  selectedCategories={selectedTemplateCategories}
                />
              </WorkspaceViewTransition>
            ) : isLoading ? (
              <WorkspaceRowListSkeleton variant="pages" rows={8} />
            ) : isError && !(isRateLimited && hasCachedPages) ? (
              <ErrorState
                title={isRateLimited ? 'Pages are temporarily busy' : 'Unable to load pages'}
                description={
                  isRateLimited
                    ? 'The server is handling too many requests right now. Your pages are safe; try again in a moment.'
                    : 'An issue occurred while loading pages. Please try again.'
                }
                error={error}
              />
            ) : filteredPages.length === 0 ? (
              <PagesEmptyState
                searchQuery={searchQuery}
                onClearSearch={() => setSearchQuery('')}
                isProjectMode={isProjectMode}
                variant={
                  isTrashTab
                    ? 'trash'
                    : activeFilter === 'archived'
                      ? 'archived'
                      : activeFilter === 'starred'
                        ? 'starred'
                        : activeFilter === 'needs-review'
                          ? 'needs-review'
                          : undefined
                }
                labelName={
                  selectedLabels.length === 1
                    ? selectedLabels[0].name
                    : selectedLabels.length > 1
                      ? `${selectedLabels.length} labels`
                      : undefined
                }
                onClearFilter={() => {
                  setSelectedLabelIds([]);
                }}
              />
            ) : isTrashTab ? (
              <WorkspaceViewTransition>
                <TrashView pages={filteredPages} />
              </WorkspaceViewTransition>
            ) : (
              <WorkspaceViewTransition>
                <ListView
                  pages={filteredPages}
                  isProjectMode={isProjectMode}
                  needsReviewPageIds={needsReviewPageIdSet}
                  pinnedPageIds={pinnedPageIdSet}
                  onTogglePin={handleTogglePin}
                  starredPageIds={starredPageIdSet}
                  onToggleStar={handleToggleStar}
                  onEdit={setEditingPage}
                  onToggleArchive={handleToggleArchive}
                />
              </WorkspaceViewTransition>
            )}
          </PageContent>

          {isCreateModalOpen && (
            <CreateModal
              isOpen={isCreateModalOpen}
              setIsOpen={(open) => { setIsCreateModalOpen(open); if (!open) setTitle(''); }}
              title={title}
              setTitle={setTitle}
              handleCreate={handleCreate}
              isCreating={createPage.isPending}
            />
          )}
          {editingPage && (
            <EditModal
              key={editingPage.id}
              isOpen={!!editingPage}
              setIsOpen={(open) => { if (!open) setEditingPage(null); }}
              page={editingPage}
              spaceId={effectiveSpaceId}
              labels={availableLabels}
            />
          )}
          {isPublishTemplateOpen && <PublishTemplateModal open={isPublishTemplateOpen} onOpenChange={setIsPublishTemplateOpen} pages={pages} isProjectMode={isProjectMode} />}
          {isImportDocModalOpen && <ImportDocumentModal isOpen={isImportDocModalOpen} setIsOpen={setIsImportDocModalOpen} spaceId={effectiveSpaceId} />}
          {isImportGithubOpen && <ImportGithubModal isOpen={isImportGithubOpen} setIsOpen={setIsImportGithubOpen} spaceId={effectiveSpaceId} />}
        </PageLayout>
      </div>
    </div>
  );
}

export function PagesView(props: { spaceId?: string } = {}) {
  return (
    <Suspense fallback={null}>
      <PagesViewContent {...props} />
    </Suspense>
  );
}

export default PagesView;
