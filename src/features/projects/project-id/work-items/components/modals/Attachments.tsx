'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { cn } from '@/shared/lib/utils';
import { sanitizeExternalHref } from '@/shared/utils/format';
import {
  FileText,
  File,
  FileCode,
  FileSpreadsheet,
  FileArchive,
  Image as ImageIcon,
  BookOpen,
  Link2,
  ExternalLink,
  Plus,
  Upload,
  X,
  Loader2,
  Check,
} from 'lucide-react';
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { Input } from '@/shared/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/shared/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/shared/components/ui/dialog';
import { usePages } from '@/features/pages/hooks/use-page';
import { useViewItems } from '@/features/library/sdk/queries/catalog.queries';
import { useUploadFilesWithToast } from '@/features/projects/project-id/work-items/hooks/use-attachment';
import type {
  Attachment,
  AttachCenterData,
  AttachmentsProps,
} from '@/features/projects/project-id/work-items/types/item.types';
import {
  getAttachmentTypeLabel,
  formatAttachmentMeta,
  normalizeAttachments,
} from '@/features/projects/project-id/work-items/utils/modal';

export type { Attachment, AttachCenterData, AttachmentsProps };

function formatLinkDomain(url: string): string {
  let hostname = url;
  try {
    hostname = new URL(url).hostname.replace(/^www\./, '');
  } catch (_err) {
    // Fallback to raw URL when hostname parsing fails
  }
  return hostname;
}

function renderFileTypeIcon(name?: string, mimeType?: string) {
  const lower = (name || '').toLowerCase();
  const mime = (mimeType || '').toLowerCase();
  if (mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|bmp|ico)$/.test(lower)) {
    return <ImageIcon className="size-3.5 shrink-0" />;
  }
  if (/\.(csv|xlsx?|ods|tsv)$/.test(lower) || mime.includes('spreadsheet')) {
    return <FileSpreadsheet className="size-3.5 shrink-0" />;
  }
  if (/\.(tex|bib|md|py|ts|tsx|js|jsx|json|yaml|yml|sh|sql|cpp|c|h|rs|go)$/.test(lower)) {
    return <FileCode className="size-3.5 shrink-0" />;
  }
  if (/\.(zip|tar|gz|rar|7z)$/.test(lower)) {
    return <FileArchive className="size-3.5 shrink-0" />;
  }
  if (/\.(pdf|docx?|txt|rtf)$/.test(lower) || mime.includes('pdf') || mime.includes('document')) {
    return <FileText className="size-3.5 shrink-0" />;
  }
  return <File className="size-3.5 shrink-0" />;
}

export function Attachments({
  attachments,
  itemId: _itemId,
  projectId,
  onRenameAttachment: _onRenameAttachment,
  onRemoveAttachment,
  onAttachPage,
  onDetachPage,
  onAttachPaper,
  onDetachPaper,
  onAttachFile,
  onAttachFiles,
  onDetachFile,
  onAttachLink,
  onDetachLink,
  onCommentAttachment: _onCommentAttachment,
  onDownloadAttachment: _onDownloadAttachment,
  hideWhenEmpty = false,
  openDialogType,
  onOpenDialogTypeChange,
  triggerFileUploadRef,
  isReadOnly = false,
}: AttachmentsProps) {
  // Normalize attachments input (supporting both structured object and legacy flat array)
  const normalized: AttachCenterData = React.useMemo(
    () => normalizeAttachments(attachments),
    [attachments],
  );

  // Dialog states for attaching
  const [internalPageOpen, setInternalPageOpen] = useState(false);
  const [internalPaperOpen, setInternalPaperOpen] = useState(false);
  const [internalLinkOpen, setInternalLinkOpen] = useState(false);

  const openPageDialog = internalPageOpen || openDialogType === 'page';
  const openPaperDialog = internalPaperOpen || openDialogType === 'paper';
  const openLinkDialog = internalLinkOpen || openDialogType === 'link';

  const setOpenPageDialog = (next: boolean) => {
    setInternalPageOpen(next);
    if (!next && openDialogType === 'page') onOpenDialogTypeChange?.(null);
  };
  const setOpenPaperDialog = (next: boolean) => {
    setInternalPaperOpen(next);
    if (!next && openDialogType === 'paper') onOpenDialogTypeChange?.(null);
  };
  const setOpenLinkDialog = (next: boolean) => {
    setInternalLinkOpen(next);
    if (!next && openDialogType === 'link') onOpenDialogTypeChange?.(null);
  };

  // Attach Page State
  const { data: rawProjectPages = [], isLoading: loadingPages } = usePages(
    openPageDialog && projectId ? projectId : '',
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

  // Attach Paper State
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
  const [paperTitle, setPaperTitle] = useState('');
  const [paperDoi, setPaperDoi] = useState('');
  const [paperCitationKey, setPaperCitationKey] = useState('');
  const [paperDialogMode, setPaperDialogMode] = useState<'library' | 'manual'>('library');
  const [paperSearchQuery, setPaperSearchQuery] = useState('');
  const [selectedLibraryPaper, setSelectedLibraryPaper] = useState<LibraryPaperItem | null>(null);

  const isProjectScoped = Boolean(projectId && projectId !== 'user' && projectId !== 'personal');
  const { data: projectLibraryData, isLoading: loadingProjectPapers } = useViewItems(
    openPaperDialog && isProjectScoped ? projectId : undefined,
    'all',
    paperSearchQuery,
  );
  const { data: userLibraryData, isLoading: loadingUserPapers } = useViewItems(
    openPaperDialog ? 'user' : undefined,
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

  // Attach Link State
  const [linkTitle, setLinkTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');

  // File direct upload state
  const uploadFilesWithToast = useUploadFilesWithToast();
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [uploadingFiles, setUploadingFiles] = useState(false);

  React.useEffect(() => {
    if (!triggerFileUploadRef) return;
    triggerFileUploadRef.current = () => fileInputRef.current?.click();
    return () => {
      triggerFileUploadRef.current = null;
    };
  }, [triggerFileUploadRef]);

  const handleDirectFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const fileList = Array.from(files);
    setUploadingFiles(true);
    let results: Array<{ file: File; url: string; fileId?: string }> | null = null;
    try {
      results = await uploadFilesWithToast(fileList, {
        projectId,
        showSuccessToast: true,
        successMessage: 'File attached successfully',
        errorMessage: 'Failed to upload file',
      });
    } catch (_err) {
      // Toast already handled by uploadFilesWithToast
    } finally {
      setUploadingFiles(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
    if (!results) return;
    if (onAttachFiles) {
      onAttachFiles(
        results.map(({ file: f, url: uploadedUrl, fileId }) => ({
          name: f.name,
          url: uploadedUrl,
          size: f.size,
          type: f.type,
          fileId,
        }))
      );
    } else {
      results.forEach(({ file: f, url: uploadedUrl, fileId }) => {
        onAttachFile?.({
          name: f.name,
          url: uploadedUrl,
          size: f.size,
          type: f.type,
          fileId,
        });
      });
    }
  };

  const handleConfirmAttachPage = () => {
    if (!selectedPageId) return;
    const found = projectPages.find((p) => p.id === selectedPageId);
    const title = found?.title || customPageTitle.trim() || 'Untitled Page';
    onAttachPage?.({ pageId: selectedPageId, title });
    setOpenPageDialog(false);
    setSelectedPageId('');
    setCustomPageTitle('');
  };

  const handleConfirmAttachLibraryPaper = () => {
    if (!selectedLibraryPaper) return;
    const paperId = selectedLibraryPaper.id || `paper-${Date.now()}`;
    const title = selectedLibraryPaper.title || 'Untitled Paper';
    const doi = selectedLibraryPaper.doi || undefined;
    const citationKey =
      selectedLibraryPaper.citationKey ||
      selectedLibraryPaper.extra?.citationKey ||
      undefined;

    onAttachPaper?.({
      paperId,
      title,
      doi,
      citationKey,
    });
    setOpenPaperDialog(false);
    setSelectedLibraryPaper(null);
    setPaperSearchQuery('');
  };

  const handleConfirmAttachPaper = () => {
    if (paperDialogMode === 'library') {
      handleConfirmAttachLibraryPaper();
      return;
    }
    if (!paperTitle.trim()) return;
    const paperId = `paper-${Date.now()}`;
    onAttachPaper?.({
      paperId,
      title: paperTitle.trim(),
      doi: paperDoi.trim() || undefined,
      citationKey: paperCitationKey.trim() || undefined,
    });
    setOpenPaperDialog(false);
    setPaperTitle('');
    setPaperDoi('');
    setPaperCitationKey('');
  };

  const handleConfirmAttachLink = () => {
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
    onAttachLink?.({
      title,
      url: safeUrl,
    });
    setOpenLinkDialog(false);
    setLinkTitle('');
    setLinkUrl('');
  };

  const pagesCount = normalized.pages?.length || 0;
  const papersCount = normalized.papers?.length || 0;
  const filesCount = normalized.files?.length || 0;
  const linksCount = normalized.links?.length || 0;
  const totalAttachments = pagesCount + papersCount + filesCount + linksCount;

  if (totalAttachments === 0 && isReadOnly) {
    return null;
  }

  const showSection = !hideWhenEmpty || totalAttachments > 0 || uploadingFiles;

  const cardClass =
    'group flex items-center justify-between gap-2 px-2 h-8 rounded hover:bg-muted/50 transition-colors';
  const iconTileClass =
    'flex size-4 shrink-0 items-center justify-center text-muted-foreground';

  return (
    <>
      {!isReadOnly && (
        <input
          ref={fileInputRef}
          type="file"
          multiple
          aria-label="Upload attachment files"
          className="hidden"
          onChange={handleDirectFileUpload}
        />
      )}

      {showSection && (
        <div className="space-y-2">
          {/* Compact Section Header with Unified Plus Action Menu */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-13 font-medium text-foreground">Attachments</span>

            {!isReadOnly && (
              <div className="flex items-center gap-1.5">
                {uploadingFiles && (
                  <span className="inline-flex items-center gap-1 text-11 text-muted-foreground select-none">
                    <Loader2 className="size-3 animate-spin shrink-0" />
                    <span>Uploading...</span>
                  </span>
                )}

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={uploadingFiles}
                      aria-label="Add attachment"
                      title="Add attachment"
                      className="size-6 rounded text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer shrink-0 shadow-none outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      <Plus className="size-3.5 shrink-0" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    className="w-48 rounded-md border border-border p-1 bg-popover shadow-overlay"
                  >
                    <DropdownMenuItem
                      onSelect={() => setOpenPageDialog(true)}
                      className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                    >
                      <FileText className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                      <span>Editor page</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => setOpenPaperDialog(true)}
                      className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                    >
                      <BookOpen className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                      <span>Research paper</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => fileInputRef.current?.click()}
                      className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                    >
                      <Upload className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                      <span>Upload file</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => setOpenLinkDialog(true)}
                      className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
                    >
                      <Link2 className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                      <span>External link</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )}
          </div>

          {/* Simple Attachment List (shown only when attachments exist) */}
          {totalAttachments > 0 && (
            <div className="divide-y divide-border/50">
          {normalized.pages?.map((page) => {
            const targetPageId =
              (page as { pageId?: string; id?: string }).pageId || page.id || '';
            const pageHref = projectId
              ? `/projects/${projectId}/pages/${targetPageId}`
              : `/pages/${targetPageId}`;
            return (
              <div key={page.id || targetPageId} className={cardClass}>
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <div className={iconTileClass}>
                    <FileText className="size-3.5 shrink-0" />
                  </div>
                  <Link
                    href={pageHref}
                    target="_blank"
                    className="block min-w-0 flex-1 truncate text-12 font-medium text-foreground leading-snug"
                  >
                    {page.title || (page as { name?: string }).name || page.slug || 'Untitled page'}
                  </Link>
                </div>

                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity shrink-0">
                  <Link
                    href={pageHref}
                    target="_blank"
                    className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                    title={projectId ? 'Open Page in Project' : 'Open in LaTeX Editor'}
                    aria-label={`Open page ${page.title}`}
                  >
                    <ExternalLink className="size-3.5 shrink-0" />
                  </Link>
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={() => onDetachPage?.(targetPageId)}
                      className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-muted transition-colors cursor-pointer"
                      title="Detach Page"
                      aria-label={`Detach page ${page.title}`}
                    >
                      <X className="size-3.5 shrink-0" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {normalized.papers?.map((paper) => {
            const targetPaperId =
              (paper as { paperId?: string; id?: string }).paperId || paper.id || '';
            const paperHref = paper.doi
              ? `https://doi.org/${paper.doi}`
              : targetPaperId
                ? `/library/papers/${targetPaperId}`
                : null;
            const paperSubtitle =
              [
                paper.citationKey ? `@${paper.citationKey}` : null,
                paper.doi ? `DOI ${paper.doi}` : null,
              ]
                .filter(Boolean)
                .join(' · ') || 'Research paper';

            return (
              <div key={paper.id || targetPaperId} className={cardClass}>
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <div className={iconTileClass}>
                    <BookOpen className="size-3.5 shrink-0" />
                  </div>
                  <div className="min-w-0 flex-1">
                    {paper.doi ? (
                      <a
                        href={`https://doi.org/${paper.doi}`}
                        target="_blank"
                        rel="noreferrer"
                        className="block truncate text-12 font-medium text-foreground hover:underline leading-snug"
                      >
                        {paper.title}
                      </a>
                    ) : paperHref ? (
                      <Link
                        href={paperHref}
                        target="_blank"
                        className="block truncate text-12 font-medium text-foreground hover:underline leading-snug"
                      >
                        {paper.title}
                      </Link>
                    ) : (
                      <span className="block truncate text-12 font-medium text-foreground leading-snug">
                        {paper.title}
                      </span>
                    )}
                    <p className="truncate font-mono text-11 text-muted-foreground leading-tight mt-0.5">
                      {paperSubtitle}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity shrink-0">
                  {paper.doi ? (
                    <a
                      href={`https://doi.org/${paper.doi}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                      title="Open DOI resolver"
                      aria-label={`Open DOI for ${paper.title}`}
                    >
                      <ExternalLink className="size-3.5 shrink-0" />
                    </a>
                  ) : targetPaperId ? (
                    <Link
                      href={`/library/papers/${targetPaperId}`}
                      target="_blank"
                      className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                      title="Open in Library"
                      aria-label={`Open ${paper.title} in Library`}
                    >
                      <ExternalLink className="size-3.5 shrink-0" />
                    </Link>
                  ) : null}

                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={() => onDetachPaper?.(targetPaperId)}
                      className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-muted transition-colors cursor-pointer"
                      title="Detach Paper"
                      aria-label={`Detach paper ${paper.title}`}
                    >
                      <X className="size-3.5 shrink-0" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {normalized.files?.map((item) => {
            const typeLabel = getAttachmentTypeLabel(item);
            const rawTime = item.uploadedAt || item.createdAt;
            const metaText = rawTime ? formatAttachmentMeta(rawTime) : '';
            const sizeLabel =
              typeof item.size === 'number'
                ? `${Math.max(1, Math.round(item.size / 1024))} KB`
                : item.size || typeLabel;
            const subtitleParts = [sizeLabel, metaText].filter(Boolean);
            const safeFileUrl = sanitizeExternalHref(item.url);
            return (
              <div key={item.id || item.url} className={cardClass}>
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <div className={iconTileClass}>
                    {renderFileTypeIcon(item.name, item.type ?? undefined)}
                  </div>
                  {safeFileUrl ? (
                    <a
                      href={safeFileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block min-w-0 flex-1 truncate text-12 font-medium text-foreground leading-snug"
                      title={item.name}
                    >
                      {item.name}
                    </a>
                  ) : (
                    <span
                      className="block min-w-0 flex-1 truncate text-12 font-medium text-foreground leading-snug"
                      title={item.name}
                    >
                      {item.name}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity shrink-0">
                  {safeFileUrl && (
                    <a
                      href={safeFileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                      title="Open file"
                      aria-label={`Open file ${item.name}`}
                    >
                      <ExternalLink className="size-3.5 shrink-0" />
                    </a>
                  )}
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={() => {
                        const id = item.id;
                        if (!id) return;
                        if (onDetachFile) onDetachFile(id);
                        else if (onRemoveAttachment) onRemoveAttachment(id);
                      }}
                      className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-muted transition-colors cursor-pointer"
                      title="Remove file"
                      aria-label={`Remove file ${item.name}`}
                    >
                      <X className="size-3.5 shrink-0" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {normalized.links?.map((link, idx) => {
            const safeLinkHref = sanitizeExternalHref(link.url);
            return (
            <div key={`${link.url}-${idx}`} className={cardClass}>
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <div className={iconTileClass}>
                  <Link2 className="size-3.5 shrink-0" />
                </div>
                <div className="min-w-0 flex-1">
                  {safeLinkHref ? (
                    <a
                      href={safeLinkHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block truncate text-12 font-medium text-foreground hover:underline leading-snug"
                    >
                      {link.title}
                    </a>
                  ) : (
                    <span className="block truncate text-12 font-medium text-muted-foreground leading-snug">
                      {link.title}
                    </span>
                  )}
                  <p className="truncate text-11 text-muted-foreground leading-tight mt-0.5">
                    {formatLinkDomain(link.url)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity shrink-0">
                {safeLinkHref && (
                  <a
                    href={safeLinkHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                    title="Open Link"
                    aria-label={`Open link ${link.title}`}
                  >
                    <ExternalLink className="size-3.5 shrink-0" />
                  </a>
                )}
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() => onDetachLink?.(idx)}
                    className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-muted transition-colors cursor-pointer"
                    title="Remove Link"
                    aria-label={`Remove link ${link.title}`}
                  >
                    <X className="size-3.5 shrink-0" />
                  </button>
                )}
              </div>
            </div>
            );
          })}
            </div>
          )}
        </div>
      )}

      {/* ── DIALOG: ATTACH EDITOR PAGE ─────────────────────────────────────── */}
      <Dialog open={openPageDialog} onOpenChange={setOpenPageDialog}>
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
                            isSelected && 'bg-primary/10 ring-1 ring-inset ring-primary/30 font-medium'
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
              onClick={() => setOpenPageDialog(false)}
              className="h-8 px-3 text-13 font-medium relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring text-foreground hover:bg-muted"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!selectedPageId}
              onClick={handleConfirmAttachPage}
              className="h-8 px-3 text-13 font-medium relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring bg-primary text-primary-foreground hover:bg-primary-hover"
            >
              Attach Page
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── DIALOG: ATTACH RESEARCH PAPER ──────────────────────────────────── */}
      <Dialog open={openPaperDialog} onOpenChange={setOpenPaperDialog}>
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

          {/* Mode Switcher */}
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
              <Command shouldFilter={false} className="rounded-md border border-border bg-popover text-popover-foreground">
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
                                : 'border-border hover:bg-muted/60'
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
                                  <ArchivalTag value={citationKey} type="bibtex" copyable={false} borderless={false}>
                                    @{citationKey}
                                  </ArchivalTag>
                                )}
                              </div>
                            </div>
                            {isSelected && (
                              <Check className="size-4 text-primary shrink-0 mt-0.5" />
                            )}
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
              onClick={() => setOpenPaperDialog(false)}
              className="h-8 px-3 text-13 font-medium relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring text-foreground hover:bg-muted"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={
                paperDialogMode === 'library'
                  ? !selectedLibraryPaper
                  : !paperTitle.trim()
              }
              onClick={handleConfirmAttachPaper}
              className="h-8 px-3 text-13 font-medium relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring bg-primary text-primary-foreground hover:bg-primary-hover"
            >
              Attach Paper
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── DIALOG: ATTACH EXTERNAL LINK ───────────────────────────────────── */}
      <Dialog open={openLinkDialog} onOpenChange={setOpenLinkDialog}>
        <DialogContent className="sm:max-w-md rounded-md shadow-raised-200">
          <DialogHeader>
            <DialogTitle className="sr-only">Add external link</DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-1">
            <div>
              <label className="text-11 font-medium text-foreground block mb-1">
                URL
              </label>
              <Input
                placeholder="https://example.com"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                className="h-8 text-13 placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>

            <div>
              <label className="text-11 font-medium text-foreground block mb-1">
                Title
              </label>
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
              onClick={() => setOpenLinkDialog(false)}
              className="h-8 px-3 text-13 font-medium relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring text-foreground hover:bg-muted"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!linkUrl.trim()}
              onClick={handleConfirmAttachLink}
              className="h-8 px-3 text-13 font-medium relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring bg-primary text-primary-foreground hover:bg-primary-hover"
            >
              Add Link
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default Attachments;

