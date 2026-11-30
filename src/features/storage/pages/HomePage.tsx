'use client';

import { useMemo, useState, useCallback, useEffect } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import { toast } from 'sonner';
import { Home, Folder, Users, Star, Trash2 } from 'lucide-react';

import {
  useSectionFiles,
  useToggleStarItem,
  useDeleteItem,
  useRestoreItem,
  usePermanentlyDeleteItem,
  useMoveItem,
  useFolderPath,
  useStorageQueryParams,
} from '@/features/storage/hooks/use-storage';
import {
  useStorageUIStore,
  usePreviewStore,
  useStorageSelectionStore,
  type StorageSection,
} from '../store/storage-ui.store';
import { StorageViewContainer } from '../components/layout/StorageViewContainer';
import type {
  StorageItem,
  BreadcrumbSegment,
} from '@/features/storage/types/storage.types';
import { canDropIntoFolder } from '../utils/storage.util';
import { downloadFileAuthorized } from '@/shared/lib/file-client';
import Topbar from '../components/layout/Topbar';
import { BulkActionBar } from '../components/actions/BulkActionBar';
import StorageDropzoneOverlay from '../components/dropzone/StorageDropzoneOverlay';
import { useTopbar } from '../hooks/use-topbar';
import { useWorkspaceContextStore } from '@/features/shell/store/workspace-context.store';

const Preview = dynamic(
  () => import('@/features/storage/components/preview/Preview'),
  { ssr: false },
);

const VersionHistoryModal = dynamic(
  () => import('@/features/storage/components/modal/VersionHistoryModal'),
  { ssr: false },
);

const ScientificViewerModal = dynamic(
  () => import('@/features/storage/components/preview/ScientificViewerModal'),
  { ssr: false },
);

const ROOT_NAME = 'All Files';

export interface UnifiedStoragePageProps {
  initialSection?: StorageSection;
  initialFolderId?: string | null;
}

export default function HomePage({
  initialSection,
  initialFolderId,
}: UnifiedStoragePageProps = {}) {
  const params = useParams<{ projectId?: string }>();
  const searchParams = useSearchParams();
  const activeSpace = useWorkspaceContextStore((s) => s.activeSpace);

  const routeProjectId =
    params?.projectId && params.projectId !== 'personal'
      ? params.projectId
      : undefined;

  const activeSpaceId =
    routeProjectId ||
    (activeSpace.type === 'project' &&
    activeSpace.projectId &&
    activeSpace.projectId !== 'personal'
      ? activeSpace.projectId
      : undefined);

  // Storage UI Store State
  const activeSection = useStorageUIStore((s) => s.activeSection);
  const setActiveSection = useStorageUIStore((s) => s.setActiveSection);
  const currentFolderId = useStorageUIStore((s) => s.currentFolderId);
  const setCurrentFolderId = useStorageUIStore((s) => s.setCurrentFolderId);
  const highlightedItemId = useStorageUIStore((s) => s.highlightedItemId);
  const setHighlightedItemId = useStorageUIStore((s) => s.setHighlightedItemId);
  const navigateToFolder = useStorageUIStore((s) => s.navigateToFolder);

  const versionModalItem = useStorageUIStore((s) => s.versionModalItem);
  const closeVersionModal = useStorageUIStore((s) => s.closeVersionModal);
  const scientificViewerItem = useStorageUIStore((s) => s.scientificViewerItem);
  const closeScientificViewer = useStorageUIStore((s) => s.closeScientificViewer);

  const clearSelection = useStorageSelectionStore((s) => s.clearSelection);
  const selectedItem = usePreviewStore((s) => s.selectedItem);
  const setSelectedItem = usePreviewStore((s) => s.setSelectedItem);
  const isPreviewOpen = Boolean(selectedItem);

  const { searchQuery, setSearchQuery, queryParams } = useStorageQueryParams();

  const [draggingItem, setDraggingItem] = useState<StorageItem | null>(null);

  // Sync state with URL params on mount / navigation
  useEffect(() => {
    const viewParam =
      (searchParams?.get('view') as StorageSection) || initialSection || 'home';
    const folderParam = searchParams?.get('folder') || initialFolderId || null;
    const highlightParam = searchParams?.get('highlight') || null;

    const state = useStorageUIStore.getState();
    if (viewParam !== state.activeSection) {
      state.setActiveSection(viewParam, false);
    }
    if (folderParam !== state.currentFolderId) {
      state.setCurrentFolderId(folderParam, false);
    }
    if (highlightParam !== state.highlightedItemId) {
      state.setHighlightedItemId(highlightParam, false);
    }
  }, [searchParams, initialSection, initialFolderId]);

  // Handle browser back/forward buttons (popstate)
  useEffect(() => {
    const handlePopState = () => {
      const url = new URL(window.location.href);
      const view = (url.searchParams.get('view') as StorageSection) || 'home';
      const folder = url.searchParams.get('folder');
      const highlight = url.searchParams.get('highlight');

      setActiveSection(view, false);
      setCurrentFolderId(folder, false);
      setHighlightedItemId(highlight, false);
      clearSelection();
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [
    setActiveSection,
    setCurrentFolderId,
    setHighlightedItemId,
    clearSelection,
  ]);

  // Reset current folder and selection when switching between Personal Space and Project Space
  useEffect(() => {
    setCurrentFolderId(null, false);
    clearSelection();
  }, [activeSpaceId, setCurrentFolderId, clearSelection]);

  // Upload handler for current active folder
  const activeUploadFolder =
    activeSection === 'my-files' ? currentFolderId : null;
  const { handleUploadFiles } = useTopbar({
    spaceId: activeSpaceId,
    parentId: activeUploadFolder,
    searchQuery,
    onSearchChange: setSearchQuery,
  });

  // ── Unified Section Infinite Query ─────────────────────────────────────────
  const activeQuery = useSectionFiles(
    activeSection,
    activeSpaceId,
    currentFolderId,
    queryParams,
  );

  const { data: folderPathData } = useFolderPath(
    activeSection === 'my-files' ? currentFolderId : null,
  );

  // ── Mutations ──────────────────────────────────────────────────────────────
  const { mutateAsync: handleToggleStar } = useToggleStarItem();
  const { mutateAsync: handleDelete } = useDeleteItem();
  const { mutateAsync: handleRestore } = useRestoreItem();
  const { mutateAsync: handlePermanentlyDelete } = usePermanentlyDeleteItem();
  const { mutateAsync: moveItem } = useMoveItem();

  // Breadcrumbs for My Files
  const breadcrumbs: BreadcrumbSegment[] = useMemo(() => {
    if (activeSection !== 'my-files') return [];
    if (!currentFolderId || !folderPathData?.path?.length) {
      return [{ id: null, name: ROOT_NAME }];
    }
    return [{ id: null, name: ROOT_NAME }, ...folderPathData.path];
  }, [activeSection, currentFolderId, folderPathData?.path]);

  const currentFolderName =
    breadcrumbs.length > 1
      ? breadcrumbs[breadcrumbs.length - 1]?.name
      : ROOT_NAME;

  // File collection from paginated response
  const files = useMemo(
    () =>
      (activeQuery.data?.pages.flatMap(
        (page: { files?: StorageItem[] }) => page.files || [],
      ) || []) as StorageItem[],
    [activeQuery.data?.pages],
  );

  // Keep Preview panel's selectedItem in sync with live query results
  useEffect(() => {
    if (!selectedItem || activeQuery.isLoading) return;
    const updated = files.find((f) => f.id === selectedItem.id);
    if (updated && updated !== selectedItem) {
      setSelectedItem(updated);
    }
  }, [files, selectedItem, activeQuery.isLoading, setSelectedItem]);

  // ── Navigation Handlers (clearSelection is automatic in store) ─────────────
  const handleFolderClick = useCallback(
    (folder: StorageItem) => {
      navigateToFolder(folder.id);
    },
    [navigateToFolder],
  );

  const handleBreadcrumbNavigate = useCallback(
    (folderId: string | null) => {
      navigateToFolder(folderId);
    },
    [navigateToFolder],
  );

  const handleOpenLocation = useCallback(
    (item: StorageItem) => {
      navigateToFolder(item.parentId || null, item.id);
    },
    [navigateToFolder],
  );

  const handleDownload = async (item: StorageItem) => {
    if (!item.url) return;
    try {
      await downloadFileAuthorized(item.url, item.filename);
    } catch {
      toast.error(`Failed to download "${item.filename}"`);
    }
  };

  // ── Drag & Drop Move Handlers (My Files) ────────────────────────────────────
  const handleDragStart = useCallback((item: StorageItem) => {
    setDraggingItem(item);
  }, []);

  const handleDropOnFolder = useCallback(
    async (folder: StorageItem) => {
      if (!canDropIntoFolder(draggingItem, folder)) return;
      const itemName = draggingItem!.filename;
      try {
        await moveItem({ itemId: draggingItem!.id, parentId: folder.id });
        toast.success(`Moved "${itemName}" into "${folder.filename}"`);
      } catch {
        toast.error(`Failed to move "${itemName}"`);
      } finally {
        setDraggingItem(null);
      }
    },
    [draggingItem, moveItem],
  );

  const handleFilesDrop = useCallback(
    (droppedFiles: File[]) => {
      void handleUploadFiles(droppedFiles, activeUploadFolder);
    },
    [handleUploadFiles, activeUploadFolder],
  );

  const isTrash = activeSection === 'trash';

  const viewProps = {
    items: files,
    highlightedItemId: activeSection === 'my-files' ? highlightedItemId : null,
    isReadOnly: false,
    isTrash,
    hasMore: activeQuery.hasNextPage,
    isFetchingNextPage: activeQuery.isFetchingNextPage,
    onLoadMore: activeQuery.fetchNextPage,
    onFolderClick: isTrash ? undefined : handleFolderClick,
    onToggleStar: isTrash
      ? undefined
      : (id: string) => {
          void handleToggleStar(id);
        },
    onDelete: isTrash
      ? (id: string) => {
          void handlePermanentlyDelete(id);
        }
      : (id: string) => {
          void handleDelete(id);
        },
    onRestore: isTrash
      ? (id: string) => {
          void handleRestore(id);
        }
      : undefined,
    onDownload: handleDownload,
    onOpenLocation:
      activeSection !== 'my-files' && !isTrash ? handleOpenLocation : undefined,
    onFileClick: (item: StorageItem) => setSelectedItem(item),
    onDragStartFile: activeSection === 'my-files' ? handleDragStart : undefined,
    onDropOnFolder:
      activeSection === 'my-files' ? handleDropOnFolder : undefined,
  };

  // ── Topbar Metadata ────────────────────────────────────────────────────────
  const topbarConfig = useMemo(() => {
    switch (activeSection) {
      case 'home':
        return { title: 'Home', icon: Home };
      case 'my-files':
        return { title: currentFolderName, icon: Folder };
      case 'shared':
        return { title: 'Shared', icon: Users };
      case 'starred':
        return { title: 'Starred', icon: Star };
      case 'trash':
        return { title: 'Trash', icon: Trash2 };
      default:
        return { title: 'Home', icon: Home };
    }
  }, [activeSection, currentFolderName]);

  return (
    <div className="h-full flex min-h-0 overflow-hidden bg-background relative">
      {/* Main Left Column: Topbar (Header + Tabs) & File View Content */}
      <div className="flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden relative">
        <Topbar
          title={topbarConfig.title}
          icon={topbarConfig.icon}
          breadcrumbs={activeSection === 'my-files' ? breadcrumbs : undefined}
          onBreadcrumbNavigate={
            activeSection === 'my-files' ? handleBreadcrumbNavigate : undefined
          }
          spaceId={activeSpaceId}
          parentId={activeUploadFolder}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
        />

        <main className="flex-1 min-h-0 flex overflow-hidden relative">
          <div className="@container h-full flex-1 min-w-0 w-full relative z-10 overflow-y-auto">
            <StorageDropzoneOverlay
              onFilesDrop={handleFilesDrop}
              folderName={
                activeSection === 'my-files' ? currentFolderName : 'All files'
              }
            >
              <StorageViewContainer
                isLoading={activeQuery.isLoading && !activeQuery.data}
                isError={activeQuery.isError}
                error={activeQuery.error || new Error('Internal Server Error')}
                viewProps={viewProps}
                searchQuery={searchQuery}
              />
            </StorageDropzoneOverlay>
          </div>
          {isPreviewOpen && <Preview />}
        </main>

        <BulkActionBar items={files} isTrash={isTrash} />
      </div>

      {versionModalItem && (
        <VersionHistoryModal
          open={Boolean(versionModalItem)}
          onOpenChange={(open) => {
            if (!open) closeVersionModal();
          }}
          file={versionModalItem}
        />
      )}

      {scientificViewerItem && (
        <ScientificViewerModal
          open={Boolean(scientificViewerItem)}
          onOpenChange={(open) => {
            if (!open) closeScientificViewer();
          }}
          file={scientificViewerItem}
        />
      )}
    </div>
  );
}
