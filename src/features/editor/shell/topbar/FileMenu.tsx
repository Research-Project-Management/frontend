'use client';

/**
 * FileMenu.tsx
 *
 * Topbar File dropdown menu.
 */

import React from 'react';
import { useParams, usePathname } from 'next/navigation';
import { MenubarMenu, MenubarTrigger, MenubarContent, MenubarItem, MenubarSub, MenubarSubTrigger, MenubarSubContent, MenubarSeparator } from '@/shared/components/ui/menubar';
import { useEffectiveSessionMode, usePageStore } from '@/features/editor/core/store/editor.store';
import { isEffectiveSessionReadOnly } from '@/features/editor/domain/permissions/editing-capability.policy';
import { useCompileStore } from '@/features/editor/core/store/compile.store';
import { useWorkspaceStore } from '@/features/editor/core/store/workspace.store';
import { useEditorInstance } from '@/features/editor/core/hooks/useEditorInstance';
import { editorCommandBus } from '@/features/editor/core/bus/command-bus';
import { sessionCoordinator } from '@/features/editor/core/coordinator/session.coordinator';
import { Download, FileArchive, FileText, FileCode, Archive, Calculator, Settings, History } from 'lucide-react';
import { GitHubIcon } from '@/shared/components/icons';
import { usePageTitleActions } from '@/features/editor/core/hooks/usePageTitleActions';
import { isPersonalSpaceRoute } from '@/features/shell/lib/space-routing';

export function FileMenu({ value = 'file' }: { value?: string } = {}) {
  const params = useParams<{ pageId?: string; projectId?: string }>();
  const pathname = usePathname();
  const { getContent } = useEditorInstance();
  const isLocked = isEffectiveSessionReadOnly(useEffectiveSessionMode());
  const pdfUrl = useCompileStore((s) => s.pdfUrl);
  const currentPage = usePageStore((s) => s.currentPage);
  const activeFilePage = usePageStore((s) => s.activeFilePage);
  const storeProjectId = usePageStore((s) =>
    s.spaceType === 'personal' ? '' : s.projectId || s.spaceId,
  );

  const effectiveProjectId =
    isPersonalSpaceRoute(pathname) || !params?.projectId
      ? ''
      : params.projectId || storeProjectId || '';

  const {
    isCopying,
    isExporting: isZipping,
    handleMakeCopy,
    handleDownloadPdf,
    handleDownloadZip,
    handleDownloadArxiv,
    handleExportWord,
    handleExportMarkdown,
    handleExportHtml,
  } = usePageTitleActions({
    effectiveProjectId,
    displayTitle: currentPage?.title || 'Untitled page',
    currentPage,
    activeFilePage,
    getContent,
    pdfUrl,
    fallbackRootId: params?.pageId,
  });

  const handleGithubSync = () => {
    editorCommandBus.dispatch({
      type: 'dialog:open',
      dialog: 'project-settings',
      payload: { tab: 'github', view: 'github' },
    });
  };

  const handleNewFile = () => {
    if (isLocked) return;
    useWorkspaceStore.getState().setActiveSidebarTab('files');
    useWorkspaceStore.getState().setSidebarLeftOpen(true);
    editorCommandBus.dispatch({ type: 'dialog:open', dialog: 'new-file' });
  };

  const handleNewFolder = () => {
    if (isLocked) return;
    useWorkspaceStore.getState().setActiveSidebarTab('files');
    useWorkspaceStore.getState().setSidebarLeftOpen(true);
    editorCommandBus.dispatch({ type: 'dialog:open', dialog: 'new-folder' });
  };

  const handleUploadFile = () => {
    if (isLocked) return;
    useWorkspaceStore.getState().setActiveSidebarTab('files');
    useWorkspaceStore.getState().setSidebarLeftOpen(true);
    editorCommandBus.dispatch({ type: 'dialog:open', dialog: 'add-files', payload: { initialTab: 'upload' } });
  };

  const handleImportFromPage = () => {
    if (isLocked) return;
    useWorkspaceStore.getState().setActiveSidebarTab('files');
    useWorkspaceStore.getState().setSidebarLeftOpen(true);
    editorCommandBus.dispatch({ type: 'dialog:open', dialog: 'add-files', payload: { initialTab: 'project' } });
  };

  const handleDeletedFiles = () => {
    if (isLocked) return;
    useWorkspaceStore.getState().setActiveSidebarTab('files');
    useWorkspaceStore.getState().setSidebarLeftOpen(true);
    editorCommandBus.dispatch({ type: 'dialog:open', dialog: 'deleted-files' });
  };

  const handleTemplateGallery = () => {
    if (isLocked) return;
    editorCommandBus.dispatch({ type: 'dialog:open', dialog: 'template-gallery' });
  };

  const handleWordCount = () => {
    editorCommandBus.dispatch({ type: 'dialog:open', dialog: 'word-count' });
  };

  const handleProjectSettings = () => {
    editorCommandBus.dispatch({ type: 'dialog:open', dialog: 'project-settings' });
  };

  return (
    <MenubarMenu value={value}>
      <MenubarTrigger className="px-2.5 py-1 text-xs font-medium text-foreground hover:bg-sidebar-hover data-[state=open]:bg-sidebar-accent cursor-pointer rounded-md outline-none focus-visible:ring-1 focus-visible:ring-ring select-none transition-colors">
        File
      </MenubarTrigger>
      <MenubarContent className="min-w-56 text-xs select-none">
        <MenubarItem
          disabled={isLocked}
          onClick={handleNewFile}
          className="cursor-pointer"
        >
          <span className="whitespace-nowrap">New file</span>
        </MenubarItem>
        <MenubarItem
          disabled={isLocked}
          onClick={handleNewFolder}
          className="cursor-pointer"
        >
          <span className="whitespace-nowrap">New folder</span>
        </MenubarItem>
        <MenubarItem
          disabled={isLocked}
          onClick={handleUploadFile}
          className="cursor-pointer"
        >
          <span className="whitespace-nowrap">Upload file</span>
        </MenubarItem>
        <MenubarItem
          disabled={isLocked}
          onClick={handleImportFromPage}
          className="cursor-pointer"
        >
          <span className="whitespace-nowrap">Import from another page</span>
        </MenubarItem>
        <MenubarItem
          disabled={isLocked}
          onClick={handleDeletedFiles}
          className="cursor-pointer"
        >
          <span className="whitespace-nowrap">Deleted files</span>
        </MenubarItem>
        <MenubarItem
          onClick={handleMakeCopy}
          disabled={isLocked || isCopying}
          className="cursor-pointer"
        >
          <span className="whitespace-nowrap">{isCopying ? 'Duplicating page…' : 'Make a copy'}</span>
        </MenubarItem>

        <MenubarItem
          disabled={isLocked}
          onClick={handleTemplateGallery}
          className="cursor-pointer"
        >
          <span className="whitespace-nowrap">Template gallery</span>
        </MenubarItem>

        <MenubarSeparator />

        <MenubarItem
          onClick={async () => {
            await sessionCoordinator.flushAllPending();
            editorCommandBus.dispatch({ type: 'history:open' });
          }}
          className="cursor-pointer flex items-center gap-2"
        >
          <History className="size-3.5 text-foreground/80 shrink-0" />
          <span className="whitespace-nowrap">Version history</span>
        </MenubarItem>

        <MenubarItem
          onClick={handleWordCount}
          className="cursor-pointer flex items-center gap-2"
        >
          <Calculator className="size-3.5 text-foreground/80 shrink-0" />
          <span className="whitespace-nowrap">Word count</span>
        </MenubarItem>

        <MenubarItem
          disabled={isLocked}
          onClick={handleProjectSettings}
          className="cursor-pointer flex items-center gap-2"
        >
          <Settings className="size-3.5 text-foreground/80 shrink-0" />
          <span className="whitespace-nowrap">Page settings</span>
        </MenubarItem>

        <MenubarSeparator />

        <MenubarItem
          disabled={isLocked}
          onClick={handleGithubSync}
          className="cursor-pointer flex items-center gap-2"
        >
          <GitHubIcon className="size-3.5 text-foreground/80 shrink-0" />
          <span className="whitespace-nowrap">GitHub Sync</span>
        </MenubarItem>

        <MenubarSeparator />

        <MenubarSub>
          <MenubarSubTrigger className="cursor-pointer flex items-center justify-between">
            <span className="flex items-center gap-2 whitespace-nowrap">
              <Download className="size-3.5 text-muted-foreground shrink-0" />
              <span>Download</span>
            </span>
          </MenubarSubTrigger>
          <MenubarSubContent className="min-w-48 text-xs select-none">
            <MenubarItem
              onClick={handleDownloadZip}
              disabled={isZipping}
              className="cursor-pointer flex items-center gap-2"
            >
              <FileArchive className="size-3.5 text-foreground/80 shrink-0" />
              <span className="whitespace-nowrap">Source (.zip)</span>
            </MenubarItem>
            <MenubarItem
              onClick={handleDownloadArxiv}
              disabled={isZipping}
              className="cursor-pointer flex items-center gap-2"
            >
              <Archive className="size-3.5 text-foreground/80 shrink-0" />
              <span className="whitespace-nowrap">arXiv (.zip)</span>
            </MenubarItem>
            <MenubarItem
              onClick={handleDownloadPdf}
              disabled={!pdfUrl}
              className="cursor-pointer flex items-center gap-2"
            >
              <FileText className="size-3.5 text-foreground/80 shrink-0" />
              <span className="whitespace-nowrap">PDF</span>
            </MenubarItem>
            <MenubarSeparator />
            <MenubarItem
              onClick={handleExportWord}
              className="cursor-pointer flex items-center gap-2"
            >
              <FileText className="size-3.5 text-foreground/80 shrink-0" />
              <span className="whitespace-nowrap">Word (.docx)</span>
            </MenubarItem>
            <MenubarItem
              onClick={handleExportMarkdown}
              className="cursor-pointer flex items-center gap-2"
            >
              <FileCode className="size-3.5 text-foreground/80 shrink-0" />
              <span className="whitespace-nowrap">Markdown (.md)</span>
            </MenubarItem>
            <MenubarItem
              onClick={handleExportHtml}
              className="cursor-pointer flex items-center gap-2"
            >
              <FileCode className="size-3.5 text-foreground/80 shrink-0" />
              <span className="whitespace-nowrap">HTML (.html)</span>
            </MenubarItem>
          </MenubarSubContent>
        </MenubarSub>
      </MenubarContent>
    </MenubarMenu>
  );
}

export default FileMenu;
