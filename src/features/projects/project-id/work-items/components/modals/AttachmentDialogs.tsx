'use client';

import React, { useState } from 'react';
import { BookOpen, Check, FileText, Loader2 } from 'lucide-react';
import { ArchivalTag } from '@/shared/components/ui/archival-tag';
import { Button } from '@/shared/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/shared/components/ui/command';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { Input } from '@/shared/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/shared/components/ui/tabs';
import { cn } from '@/shared/lib/utils';
import { sanitizeExternalHref } from '@/shared/utils/format';
import { usePages } from '@/features/pages/hooks/use-page';
import { useViewItems } from '@/features/library/sdk/queries/catalog.queries';
import type { AttachmentsProps } from '@/features/projects/project-id/work-items/types/item.types';

interface LibraryPaperItem {
  id?: string;
  title?: string;
  authors?: string[] | string;
  doi?: string;
  citationKey?: string;
  year?: string | number;
  extra?: { citationKey?: string; [key: string]: unknown };
  [key: string]: unknown;
}

const DIALOG_ACTION_BUTTON_CLASS =
  'h-8 px-3 text-13 font-medium relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring';

export function AttachPageDialog({
  open,
  onOpenChange,
  projectId,
  onAttachPage,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  projectId?: string;
  onAttachPage?: AttachmentsProps['onAttachPage'];
}) {
  const { data: rawProjectPages = [], isLoading: loadingPages } = usePages(
    open && projectId ? projectId : '',
  );
  const projectPages = React.useMemo(
    () =>
      rawProjectPages.map((p: { id?: string; title?: string; name?: string }) => ({
        id: p.id || '',
        title: p.title || 'Untitled Page',
      })),
    [rawProjectPages],
  );
  const [selectedPageId, setSelectedPageId] = useState('');
  const [customPageTitle, setCustomPageTitle] = useState('');

  const handleConfirm = () => {
    if (!selectedPageId) return;
    const found = projectPages.find((p) => p.id === selectedPageId);
    const title = found?.title || customPageTitle.trim() || 'Untitled Page';
    onAttachPage?.({ pageId: selectedPageId, title });
    onOpenChange(false);
    setSelectedPageId('');
    setCustomPageTitle('');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-md shadow-raised-200">
        <DialogHeader>
          <DialogTitle className="text-16 font-semibold flex items-center gap-2">
            <FileText className="size-4 text-foreground shrink-0" />
            Attach Editor Page
          </DialogTitle>
          <DialogDescription className="text-12 text-foreground/70">
            Select a LaTeX page or document from this project.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          {loadingPages ? (
            <div className="flex items-center justify-center py-6">
              <Loader2 className="size-5 animate-spin motion-reduce:animate-none text-foreground/70 shrink-0" />
            </div>
          ) : projectPages.length > 0 ? (
            <Command className="rounded-md border border-border bg-popover text-popover-foreground">
              <CommandInput placeholder="Search project pages..." className="h-8 text-xs" />
              <CommandList className="max-h-56">
                <CommandEmpty className="py-4 text-center text-xs text-muted-foreground">
                  No matching pages found.
                </CommandEmpty>
                <CommandGroup className="p-1">
                  {projectPages.map((page) => {
                    const isSelected = selectedPageId === page.id;
                    return (
                      <CommandItem
                        key={page.id}
                        value={`${page.title} ${page.id}`}
                        onSelect={() => setSelectedPageId(page.id)}
                        className={cn(
                          'flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-13 cursor-pointer',
                          isSelected && 'bg-primary/10 ring-1 ring-inset ring-primary/30 font-medium',
                        )}
                      >
                        <span className="truncate">{page.title}</span>
                        {isSelected && <Check className="size-3.5 text-primary shrink-0" />}
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              </CommandList>
            </Command>
          ) : (
            <div className="space-y-2">
              <p className="text-12 text-foreground/70">
                No existing project pages found. Enter page ID or title manually:
              </p>
              <Input
                placeholder="Page ID"
                value={selectedPageId}
                onChange={(e) => setSelectedPageId(e.target.value)}
                className="h-8 text-13 placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring"
              />
              <Input
                placeholder="Page Title"
                value={customPageTitle}
                onChange={(e) => setCustomPageTitle(e.target.value)}
                className="h-8 text-13 placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className={cn(DIALOG_ACTION_BUTTON_CLASS, 'text-foreground hover:bg-muted')}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!selectedPageId}
            onClick={handleConfirm}
            className={cn(
              DIALOG_ACTION_BUTTON_CLASS,
              'bg-primary text-primary-foreground hover:bg-primary-hover',
            )}
          >
            Attach Page
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AttachPaperDialog({
  open,
  onOpenChange,
  projectId,
  onAttachPaper,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  projectId?: string;
  onAttachPaper?: AttachmentsProps['onAttachPaper'];
}) {
  const [paperTitle, setPaperTitle] = useState('');
  const [paperDoi, setPaperDoi] = useState('');
  const [paperCitationKey, setPaperCitationKey] = useState('');
  const [paperDialogMode, setPaperDialogMode] = useState<'library' | 'manual'>('library');
  const [paperSearchQuery, setPaperSearchQuery] = useState('');
  const [selectedLibraryPaper, setSelectedLibraryPaper] = useState<LibraryPaperItem | null>(null);

  const isProjectScoped = Boolean(projectId && projectId !== 'user' && projectId !== 'personal');
  const { data: projectLibraryData, isLoading: loadingProjectPapers } = useViewItems(
    open && isProjectScoped ? projectId : undefined,
    'all',
    paperSearchQuery,
  );
  const { data: userLibraryData, isLoading: loadingUserPapers } = useViewItems(
    open ? 'user' : undefined,
    'all',
    paperSearchQuery,
  );

  const libraryPapers = React.useMemo(() => {
    const pItems = (projectLibraryData as { items?: LibraryPaperItem[] } | undefined)?.items || [];
    const uItems = (userLibraryData as { items?: LibraryPaperItem[] } | undefined)?.items || [];
    const map = new Map<string, LibraryPaperItem>();
    for (const item of [...pItems, ...uItems]) {
      if (item.id && !map.has(item.id)) {
        map.set(item.id, item);
      }
    }
    return Array.from(map.values());
  }, [projectLibraryData, userLibraryData]);

  const loadingLibraryPapers = loadingProjectPapers || loadingUserPapers;

  const handleConfirm = () => {
    if (paperDialogMode === 'library') {
      if (!selectedLibraryPaper) return;
      onAttachPaper?.({
        paperId: selectedLibraryPaper.id || `paper-${Date.now()}`,
        title: selectedLibraryPaper.title || 'Untitled Paper',
        doi: selectedLibraryPaper.doi || undefined,
        citationKey:
          selectedLibraryPaper.citationKey ||
          selectedLibraryPaper.extra?.citationKey ||
          undefined,
      });
      onOpenChange(false);
      setSelectedLibraryPaper(null);
      setPaperSearchQuery('');
      return;
    }
    if (!paperTitle.trim()) return;
    onAttachPaper?.({
      paperId: `paper-${Date.now()}`,
      title: paperTitle.trim(),
      doi: paperDoi.trim() || undefined,
      citationKey: paperCitationKey.trim() || undefined,
    });
    onOpenChange(false);
    setPaperTitle('');
    setPaperDoi('');
    setPaperCitationKey('');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg rounded-md shadow-raised-200">
        <DialogHeader>
          <DialogTitle className="text-16 font-semibold flex items-center gap-2">
            <BookOpen className="size-4 text-foreground shrink-0" />
            Attach Research Paper
          </DialogTitle>
          <DialogDescription className="text-12 text-foreground/70">
            Link a research publication, citation, or preprint to this work item.
          </DialogDescription>
        </DialogHeader>

        <div className="border-b border-border pb-2 pt-1">
          <Tabs
            value={paperDialogMode}
            onValueChange={(value) => setPaperDialogMode(value as 'library' | 'manual')}
          >
            <TabsList className="h-8 p-0.5 bg-muted/60 border border-border rounded-md">
              <TabsTrigger value="library" className="px-3 py-1 h-7 text-xs gap-1.5 cursor-pointer">
                <BookOpen className="size-3.5 shrink-0" />
                <span>From Library</span>
              </TabsTrigger>
              <TabsTrigger value="manual" className="px-3 py-1 h-7 text-xs gap-1.5 cursor-pointer">
                <FileText className="size-3.5 shrink-0" />
                <span>Manual Entry</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {paperDialogMode === 'library' ? (
          <div className="py-2">
            <Command
              shouldFilter={false}
              className="rounded-md border border-border bg-popover text-popover-foreground"
            >
              <CommandInput
                placeholder="Search papers in library by title, author, DOI..."
                value={paperSearchQuery}
                onValueChange={setPaperSearchQuery}
                className="h-9 text-13"
              />
              <CommandList className="max-h-60">
                {loadingLibraryPapers ? (
                  <div className="py-6 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
                    <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
                    Searching library...
                  </div>
                ) : libraryPapers.length > 0 ? (
                  <CommandGroup className="p-1.5 space-y-1">
                    {libraryPapers.map((paper) => {
                      const isSelected = selectedLibraryPaper?.id === paper.id;
                      const authorsList = Array.isArray(paper.authors)
                        ? paper.authors.join(', ')
                        : typeof paper.authors === 'string'
                          ? paper.authors
                          : '';
                      const doi = paper.doi;
                      const citationKey = paper.citationKey || paper.extra?.citationKey;

                      return (
                        <CommandItem
                          key={paper.id}
                          value={String(paper.id || paper.title)}
                          onSelect={() => setSelectedLibraryPaper(paper)}
                          className={cn(
                            'p-2.5 rounded-md border text-13 cursor-pointer transition-colors items-start justify-between gap-2',
                            isSelected
                              ? 'border-primary/30 bg-primary/10 ring-1 ring-inset ring-primary/30'
                              : 'border-border hover:bg-muted/60',
                          )}
                        >
                          <div className="min-w-0 flex-1">
                            <h4 className="font-semibold text-foreground truncate">
                              {paper.title || 'Untitled Paper'}
                            </h4>
                            {authorsList && (
                              <p className="text-11 text-muted-foreground truncate mt-0.5">
                                {authorsList}
                              </p>
                            )}
                            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                              {paper.year && (
                                <ArchivalTag value={String(paper.year)} copyable={false} borderless={false}>
                                  {paper.year}
                                </ArchivalTag>
                              )}
                              {doi && (
                                <ArchivalTag value={doi} type="doi" copyable={false} borderless={false}>
                                  DOI: {doi}
                                </ArchivalTag>
                              )}
                              {citationKey && (
                                <ArchivalTag
                                  value={citationKey}
                                  type="bibtex"
                                  copyable={false}
                                  borderless={false}
                                >
                                  @{citationKey}
                                </ArchivalTag>
                              )}
                            </div>
                          </div>
                          {isSelected && <Check className="size-4 text-primary shrink-0 mt-0.5" />}
                        </CommandItem>
                      );
                    })}
                  </CommandGroup>
                ) : (
                  <CommandEmpty className="py-6 text-center text-xs text-muted-foreground">
                    <p>No papers found matching query.</p>
                    <p className="text-11 mt-1">
                      Use the &quot;Manual Entry&quot; tab above if the paper is not in your library.
                    </p>
                  </CommandEmpty>
                )}
              </CommandList>
            </Command>
          </div>
        ) : (
          <div className="space-y-3 py-2">
            <div>
              <label className="text-11 font-medium text-foreground block mb-1">
                Paper Title *
              </label>
              <Input
                placeholder="e.g. Observation of Gravitational Waves"
                value={paperTitle}
                onChange={(e) => setPaperTitle(e.target.value)}
                className="h-8 text-13 placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>

            <div>
              <label className="text-11 font-medium text-foreground block mb-1">
                DOI (Digital Object Identifier)
              </label>
              <Input
                placeholder="e.g. 10.1103/PhysRevLett.116.061102"
                value={paperDoi}
                onChange={(e) => setPaperDoi(e.target.value)}
                className="h-8 text-13 placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>

            <div>
              <label className="text-11 font-medium text-foreground block mb-1">
                BibTeX Citation Key
              </label>
              <Input
                placeholder="e.g. Abbott2016"
                value={paperCitationKey}
                onChange={(e) => setPaperCitationKey(e.target.value)}
                className="h-8 text-13 placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className={cn(DIALOG_ACTION_BUTTON_CLASS, 'text-foreground hover:bg-muted')}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={paperDialogMode === 'library' ? !selectedLibraryPaper : !paperTitle.trim()}
            onClick={handleConfirm}
            className={cn(
              DIALOG_ACTION_BUTTON_CLASS,
              'bg-primary text-primary-foreground hover:bg-primary-hover',
            )}
          >
            Attach Paper
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AttachLinkDialog({
  open,
  onOpenChange,
  onAttachLink,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  onAttachLink?: AttachmentsProps['onAttachLink'];
}) {
  const [linkTitle, setLinkTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');

  const handleConfirm = () => {
    if (!linkUrl.trim()) return;
    let candidate = linkUrl.trim();
    if (/^(javascript|data|vbscript):/i.test(candidate)) return;
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
      candidate = `https://${candidate}`;
    }
    const safeUrl = sanitizeExternalHref(candidate);
    if (!safeUrl) return;
    let title = linkTitle.trim();
    if (!title) {
      try {
        title = new URL(safeUrl).hostname.replace(/^www\./, '');
      } catch (_err) {
        // Fallback to raw URL when hostname parsing fails
        title = safeUrl;
      }
    }
    onAttachLink?.({ title, url: safeUrl });
    onOpenChange(false);
    setLinkTitle('');
    setLinkUrl('');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-md shadow-raised-200">
        <DialogHeader>
          <DialogTitle className="sr-only">Add external link</DialogTitle>
        </DialogHeader>

        <div className="space-y-3 py-1">
          <div>
            <label className="text-11 font-medium text-foreground block mb-1">URL</label>
            <Input
              placeholder="https://example.com"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              className="h-8 text-13 placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>

          <div>
            <label className="text-11 font-medium text-foreground block mb-1">Title</label>
            <Input
              placeholder="Display name (optional)"
              value={linkTitle}
              onChange={(e) => setLinkTitle(e.target.value)}
              className="h-8 text-13 placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className={cn(DIALOG_ACTION_BUTTON_CLASS, 'text-foreground hover:bg-muted')}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!linkUrl.trim()}
            onClick={handleConfirm}
            className={cn(
              DIALOG_ACTION_BUTTON_CLASS,
              'bg-primary text-primary-foreground hover:bg-primary-hover',
            )}
          >
            Add Link
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
