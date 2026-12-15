'use client';

import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileCode2, Image as ImageIcon, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { useDebounce } from '@/shared/hooks/use-debounce';
import { SearchableSelectPopover } from '@/features/editor/core/surface/SearchableSelectPopover';
import { pagesService } from '@/features/editor/core/sdk';
import { invalidateFileTreeQueries } from '@/features/editor/core/queries/document.queries';
import {
  editorCommandBus,
  resolveEditorScopeFromState,
  usePageStore,
} from '@/features/editor/core';

export interface ProjectImportTabPaneProps {
  parentPageId: string | null;
  projectId?: string;
  onClose: () => void;
}

export function ProjectImportTabPane({
  parentPageId,
  projectId,
  onClose,
}: ProjectImportTabPaneProps) {
  const queryClient = useQueryClient();
  const spaceKind = usePageStore(
    (s) => resolveEditorScopeFromState(s, { pageId: parentPageId, projectId }).spaceKind,
  );
  const resolvedProjectId = usePageStore(
    (s) => resolveEditorScopeFromState(s, { pageId: parentPageId, projectId }).projectId,
  );
  const targetSpaceId =
    spaceKind === 'project' && (resolvedProjectId || projectId)
      ? (resolvedProjectId || projectId || 'personal')
      : 'personal';

  const [sourcePageId, setSourcePageId] = useState('');
  const [selectedSourcePageTitle, setSelectedSourcePageTitle] = useState('');
  const [pageSearch, setPageSearch] = useState('');
  const [sourceFileId, setSourceFileId] = useState('');
  const [targetName, setTargetName] = useState('');
  const [isImporting, setIsImporting] = useState(false);

  const trimmedPageSearch = pageSearch.trim();
  const debouncedPageSearch = useDebounce(trimmedPageSearch, 250);
  const effectivePageSearch = trimmedPageSearch ? debouncedPageSearch : '';

  const {
    data: spacePages = [],
    isLoading: isLoadingPages,
    isFetching: isFetchingPages,
  } = useQuery({
    queryKey: ['pages', 'space-import-candidates', targetSpaceId, effectivePageSearch],
    queryFn: () =>
      pagesService.docs.listSpacePages(
        targetSpaceId,
        undefined,
        effectivePageSearch || undefined,
      ),
    placeholderData: (prev) => prev,
    staleTime: 30_000,
  });

  const candidatePages = useMemo(
    () => spacePages.filter((p) => p.id && p.id !== parentPageId),
    [spacePages, parentPageId],
  );

  const pageOptions = useMemo(
    () =>
      candidatePages.map((p) => ({
        value: p.id,
        label: p.title || 'Untitled',
      })),
    [candidatePages],
  );

  const { data: sourceNodes = [], isLoading: isLoadingFiles } = useQuery({
    queryKey: ['pages', 'source-page-files', sourcePageId],
    queryFn: () => pagesService.structure.getProjectFiles(sourcePageId),
    enabled: Boolean(sourcePageId),
    staleTime: 15_000,
  });

  const candidateFiles = useMemo(
    () =>
      sourceNodes
        .filter((item) => !item.isFolder)
        .map((item) => ({
          key: item.docId || item.fileId || item.id,
          path: (item.path || item.filename || 'untitled').replace(/^\/+/, ''),
          nodeType: item.nodeType || 'DOC',
        })),
    [sourceNodes],
  );

  const fileOptions = useMemo(
    () =>
      candidateFiles.map((f) => ({
        value: f.key,
        label: f.path,
        icon:
          f.nodeType === 'FILE' ? (
            <ImageIcon className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
          ) : (
            <FileCode2 className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
          ),
      })),
    [candidateFiles],
  );

  const selectedFile = useMemo(
    () => candidateFiles.find((f) => f.key === sourceFileId) ?? null,
    [candidateFiles, sourceFileId],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceFileId) return;

    setIsImporting(true);
    const toastId = toast.loading('Importing file...');
    try {
      const cleanOverride = targetName.trim().replace(/^\/+/, '');
      const effectivePath = cleanOverride || selectedFile?.path || undefined;

      await pagesService.filestore.importFromProject(targetSpaceId, {
        sourceFileId,
        ...(targetSpaceId !== 'personal' ? { sourceProjectId: targetSpaceId } : {}),
        ...(effectivePath ? { targetPath: effectivePath, targetName: effectivePath } : {}),
        ...(parentPageId ? { parentPageId } : {}),
      });

      invalidateFileTreeQueries(queryClient, {
        parentPageId: parentPageId || undefined,
        includeDeleted: false,
      });
      editorCommandBus.dispatch({ type: 'filetree:updated' });

      toast.success(`Imported ${effectivePath || 'file'}`, { id: toastId });
      onClose();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to import file',
        { id: toastId },
      );
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex-1 flex flex-col justify-between">
      <div className="space-y-4">
        <div className="space-y-1.5 pt-1">
          <label
            htmlFor="import-source-page"
            className="text-12 font-medium text-foreground"
          >
            Source page <span className="text-destructive">*</span>
          </label>
          <SearchableSelectPopover
            id="import-source-page"
            value={sourcePageId}
            selectedLabel={selectedSourcePageTitle}
            options={pageOptions}
            searchQuery={pageSearch}
            onSearchChange={setPageSearch}
            isLoading={isFetchingPages}
            disabled={
              (isLoadingPages && candidatePages.length === 0) ||
              (!trimmedPageSearch && !effectivePageSearch && candidatePages.length === 0)
            }
            placeholder={
              isLoadingPages && candidatePages.length === 0
                ? 'Loading pages...'
                : candidatePages.length === 0 && !effectivePageSearch
                  ? 'No other pages in this space'
                  : 'Select a page'
            }
            emptyText="No matching pages"
            loadingText="Searching pages..."
            searchPlaceholder="Search pages..."
            searchAriaLabel="Search source pages"
            triggerAriaLabel="Source page"
            listboxAriaLabel="Available source pages"
            triggerClassName="h-8 w-full text-12 bg-muted/40 rounded-md border-border/60"
            onValueChange={(nextPageId) => {
              const matched = candidatePages.find((p) => p.id === nextPageId);
              setSourcePageId(nextPageId);
              setSelectedSourcePageTitle(matched?.title || '');
              setSourceFileId('');
              setTargetName('');
            }}
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="import-source-file"
            className="text-12 font-medium text-foreground"
          >
            File to import <span className="text-destructive">*</span>
          </label>
          <SearchableSelectPopover
            id="import-source-file"
            value={sourceFileId}
            options={fileOptions}
            isLoading={isLoadingFiles}
            disabled={!sourcePageId || isLoadingFiles || candidateFiles.length === 0}
            placeholder={
              !sourcePageId
                ? 'Choose a source page first'
                : isLoadingFiles
                  ? 'Loading files...'
                  : candidateFiles.length === 0
                    ? 'No files available in selected page'
                    : 'Select a file'
            }
            emptyText="No matching files"
            loadingText="Loading files..."
            searchPlaceholder="Filter files by path..."
            searchAriaLabel="Filter files to import"
            triggerAriaLabel="File to import"
            listboxAriaLabel="Files in selected page"
            triggerClassName="h-8 w-full text-12 bg-muted/40 rounded-md border-border/60"
            onValueChange={(nextFileId) => {
              setSourceFileId(nextFileId);
              const found = candidateFiles.find((f) => f.key === nextFileId);
              if (found && !targetName.trim()) {
                setTargetName(found.path);
              }
            }}
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="import-target-filename"
            className="text-12 font-medium text-foreground"
          >
            Target path in this page
          </label>
          <Input
            id="import-target-filename"
            type="text"
            value={targetName}
            onChange={(e) => setTargetName(e.target.value)}
            placeholder="e.g. chapters/related-work.tex"
            className="h-8 text-12 bg-muted/40 rounded-md border-border/60 shadow-none focus:bg-background"
          />
        </div>
      </div>

      <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-4 border-t border-border mt-6">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onClose}
          disabled={isImporting}
          className="w-full sm:w-auto h-8 px-4 text-12 font-medium cursor-pointer rounded-md border-border bg-background hover:bg-muted text-foreground shadow-none"
        >
          Cancel
        </Button>
        <Button
          type="submit"
          size="sm"
          disabled={isImporting || !sourceFileId}
          className="w-full sm:w-auto h-8 px-4 text-12 font-medium cursor-pointer rounded-md bg-primary hover:bg-primary-hover text-primary-foreground shadow-none gap-1.5"
        >
          {isImporting && (
            <Loader2
              className="size-3.5 animate-spin motion-reduce:animate-none"
              strokeWidth={1.5}
            />
          )}
          <span>Import file</span>
        </Button>
      </div>
    </form>
  );
}
