'use client';

/**
 * TemplateGalleryModal.tsx
 *
 * Unified Academic & Custom LaTeX Page Template Gallery (Overleaf parity).
 */

import React, { useState } from 'react';
import {
  ArrowLeft,
  FileArchive,
  Loader2,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/components/ui/alert-dialog';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { PlaneEmptyState } from '@/shared/components/ui/PlaneEmptyState';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { cn } from '@/shared/lib/utils';
import {
  useTemplateGallery,
  type GalleryCategoryFilter,
} from '../../hooks/useTemplateGallery';

export interface TemplateGalleryModalProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  spaceId?: string;
  initialCategory?: string;
}

const CATEGORIES = [
  { id: 'all', label: 'All templates' },
  { id: 'journal', label: 'Journal articles' },
  { id: 'conference', label: 'Conferences' },
  { id: 'thesis', label: 'Theses' },
  { id: 'book', label: 'Books' },
  { id: 'presentation', label: 'Presentations' },
  { id: 'report', label: 'Reports' },
  { id: 'cv', label: 'CVs & résumés' },
  { id: 'poster', label: 'Posters' },
  { id: 'assignment', label: 'Assignments' },
  { id: 'letter', label: 'Formal letters' },
] as const;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function TemplateGalleryModal(props: TemplateGalleryModalProps = {}) {
  const g = useTemplateGallery(props);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [showCodePreview, setShowCodePreview] = useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setShowCodePreview(false);
    }
    g.setOpen(nextOpen);
  };

  return (
    <>
    <Dialog open={g.open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="w-[calc(100vw-1.5rem)] sm:max-w-4xl max-h-[90dvh] h-[85dvh] sm:h-[600px] flex flex-col p-0 overflow-hidden rounded-md bg-background border border-border/80 shadow-raised-200 text-foreground select-none"
      >
        {/* Header: Title + Search + Close aligned on one clean bar */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-border shrink-0">
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight shrink-0">
            Template gallery
          </DialogTitle>

          <div className="flex items-center gap-2 flex-1 justify-end max-w-xs">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
              <input
                type="text"
                value={g.search}
                onChange={(e) => {
                  g.setSearch(e.target.value);
                  setShowCodePreview(false);
                }}
                placeholder="Search templates..."
                aria-label="Search templates"
                className="w-full h-8 pl-8 pr-7 text-12 rounded-md border border-border bg-background focus:border-ring focus:ring-1 focus:ring-ring text-foreground placeholder:text-muted-foreground outline-none select-text"
              />
              {g.search && (
                <button
                  type="button"
                  onClick={() => g.setSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 size-4 flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleOpenChange(false)}
              aria-label="Close template gallery"
              className="relative before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden size-7 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
            >
              <X className="size-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>
        <DialogDescription className="sr-only">
          Browse, preview, and instantiate LaTeX page templates
        </DialogDescription>

        {/* Mobile Category Horizontal Pill Strip (< md) */}
        <nav
          aria-label="Template categories"
          className="md:hidden flex items-center gap-1 px-3 py-2 border-b border-border bg-muted/20 overflow-x-auto scrollbar-none shrink-0"
        >
          {CATEGORIES.map((cat) => {
            const active = g.category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  g.setCategory(cat.id as GalleryCategoryFilter);
                  g.setSelectedId(null);
                  setShowCodePreview(false);
                }}
                className={cn(
                  'px-2.5 py-1 rounded-full text-11 font-medium shrink-0 border transition-colors cursor-pointer',
                  active
                    ? 'bg-background text-foreground border-border'
                    : 'bg-transparent text-muted-foreground hover:text-foreground border-transparent',
                )}
              >
                {cat.label}
              </button>
            );
          })}
        </nav>

        {/* 2-Column Body: Categories Sidebar + Clean Template Grid (or Source Preview) */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Column 1: Categories Sidebar */}
          <nav
            aria-label="Template categories"
            className="hidden md:flex w-44 bg-muted/20 border-r border-border/60 p-2.5 flex-col gap-0.5 overflow-y-auto shrink-0"
          >
            {CATEGORIES.map((cat) => {
              const active = g.category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    g.setCategory(cat.id as GalleryCategoryFilter);
                    g.setSelectedId(null);
                    setShowCodePreview(false);
                  }}
                  className={cn(
                    'w-full flex items-center px-2.5 py-1.5 rounded-md text-12 text-left cursor-pointer transition-colors',
                    active
                      ? 'bg-background text-foreground font-medium border border-border/60'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/60 border border-transparent',
                  )}
                >
                  <span className="truncate">{cat.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Column 2: Template Grid OR On-Demand Source Preview */}
          <div className="flex-1 flex flex-col min-w-0 bg-background overflow-hidden">
            {showCodePreview && g.selected ? (
              <>
                <div className="px-4 py-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2 min-w-0 overflow-x-auto scrollbar-none">
                    <button
                      type="button"
                      onClick={() => setShowCodePreview(false)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-11 font-medium text-foreground hover:bg-muted shrink-0 cursor-pointer border border-border bg-background"
                    >
                      <ArrowLeft className="size-3 shrink-0" />
                      <span>Back</span>
                    </button>
                    <span className="text-12 font-medium text-foreground truncate">
                      {g.selected.name}
                    </span>
                    <span className="text-border">·</span>
                    {g.files.length > 0 ? (
                      g.files.map((f) => (
                        <button
                          key={f.path}
                          type="button"
                          onClick={() => g.setPreviewPath(f.path)}
                          className={cn(
                            'px-2 py-0.5 rounded-sm text-11 font-mono transition-colors cursor-pointer shrink-0 border',
                            g.activeFile?.path === f.path
                              ? 'bg-background text-foreground font-medium border-border'
                              : 'bg-transparent text-muted-foreground hover:text-foreground border-transparent',
                          )}
                        >
                          {f.path}
                        </button>
                      ))
                    ) : (
                      <span className="text-11 font-mono text-muted-foreground">
                        {g.selected.mainFile}
                      </span>
                    )}
                  </div>

                  {g.selected.isCustom && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={g.busy}
                      onClick={() => setConfirmDeleteOpen(true)}
                      title="Delete template"
                      aria-label="Delete template"
                      className="h-7 px-2 text-11 text-muted-foreground hover:text-destructive cursor-pointer shrink-0"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                </div>

                <div className="flex-1 overflow-auto p-4 bg-muted/5 font-mono text-xs text-foreground/90 leading-relaxed whitespace-pre select-text">
                  {g.loadingDetail && !g.activeFile ? (
                    <div className="space-y-2">
                      <Skeleton className="h-3.5 w-56 rounded-sm" />
                      <Skeleton className="h-3.5 w-80 rounded-sm" />
                      <Skeleton className="h-3.5 w-64 rounded-sm" />
                    </div>
                  ) : g.activeFile?.type === 'FILE' ? (
                    <div className="h-full flex flex-col items-center justify-center text-center font-sans text-muted-foreground gap-2">
                      <FileArchive className="size-7 opacity-60" />
                      <div className="text-xs font-medium text-foreground">
                        {g.activeFile.path}
                      </div>
                      <div className="text-11">
                        Binary file (
                        {g.activeFile.path.includes('.')
                          ? g.activeFile.path.split('.').pop()?.toUpperCase() || g.activeFile.mimeType
                          : g.activeFile.mimeType}{' '}
                        · {formatBytes(g.activeFile.sizeBytes)})
                      </div>
                    </div>
                  ) : (
                    g.activeFile?.content || '% Empty file'
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 overflow-y-auto p-4">
                {g.loadingList ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div
                        key={i}
                        className="p-3.5 rounded-md border border-border/60 space-y-2"
                      >
                        <Skeleton className="h-4 w-44 rounded-sm" />
                        <Skeleton className="h-3 w-full rounded-sm opacity-70" />
                        <Skeleton className="h-3 w-24 rounded-sm opacity-50" />
                      </div>
                    ))}
                  </div>
                ) : g.items.length === 0 ? (
                  <div className="h-full flex items-center justify-center">
                    <PlaneEmptyState
                      isCompact
                      variant="search"
                      title="No templates found"
                      description="Try another category or clear your search."
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {g.items.map((tpl) => {
                      const isSelected = g.selected?.id === tpl.id;
                      const metaParts = [
                        tpl.author || null,
                        tpl.compiler !== 'pdflatex' ? tpl.compiler : null,
                        `${tpl.fileCount} ${tpl.fileCount === 1 ? 'file' : 'files'}`,
                      ].filter(Boolean);
                      return (
                        <div
                          key={tpl.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => g.setSelectedId(tpl.id)}
                          onDoubleClick={() => {
                            g.setSelectedId(tpl.id);
                            setShowCodePreview(true);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              g.setSelectedId(tpl.id);
                            }
                          }}
                          className={cn(
                            'group text-left p-3.5 rounded-md border transition-colors cursor-pointer flex flex-col justify-between gap-2 outline-none focus-visible:ring-1 focus-visible:ring-ring',
                            isSelected
                              ? 'border-primary bg-primary/[0.04]'
                              : 'border-border/70 hover:border-border hover:bg-muted/30',
                          )}
                        >
                          <div className="space-y-1 min-w-0">
                            <div
                              className={cn(
                                'text-13 font-medium truncate',
                                isSelected ? 'text-primary' : 'text-foreground',
                              )}
                            >
                              {tpl.name}
                            </div>
                            {tpl.description && (
                              <p className="text-11 text-muted-foreground line-clamp-2 leading-relaxed">
                                {tpl.description}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-1 text-11 text-muted-foreground/80">
                            <span className="truncate">{metaParts.join(' · ')}</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                g.setSelectedId(tpl.id);
                                setShowCodePreview(true);
                              }}
                              className={cn(
                                'text-11 font-medium shrink-0 cursor-pointer transition-opacity hover:underline',
                                isSelected
                                  ? 'text-primary opacity-100'
                                  : 'text-muted-foreground opacity-0 group-hover:opacity-100 focus:opacity-100',
                              )}
                            >
                              Preview
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-2.5 border-t border-border bg-background flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 flex-1 min-w-0 sm:max-w-sm">
            <label
              htmlFor="template-page-title"
              className="text-11 font-medium text-muted-foreground shrink-0"
            >
              Title
            </label>
            <Input
              id="template-page-title"
              value={g.pageTitle}
              onChange={(e) => g.setPageTitle(e.target.value)}
              disabled={!g.selected || g.busy}
              placeholder="Page title..."
              onKeyDown={(e) => {
                if (e.key === 'Enter' && g.selected && !g.busy) {
                  e.preventDefault();
                  void g.instantiate();
                }
              }}
              className="h-8 text-12 rounded-md shadow-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>

          <div className="flex items-center justify-end gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={g.busy}
              onClick={() => g.setOpen(false)}
              className="h-8 px-3.5 text-12 font-medium cursor-pointer"
            >
              Cancel
            </Button>

            <Button
              type="button"
              size="sm"
              disabled={!g.selected || g.busy}
              onClick={g.instantiate}
              className="h-8 gap-1.5 px-3.5 text-12 font-medium cursor-pointer"
            >
              {g.busy && (
                <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
              )}
              <span>{g.busy ? 'Creating…' : 'Use template'}</span>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>

    {confirmDeleteOpen && g.selected?.isCustom && (
      <AlertDialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <AlertDialogContent className="w-[95vw] sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete template permanently?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              <span className="font-medium text-foreground">&ldquo;{g.selected.name}&rdquo;</span> will be permanently deleted and cannot be restored.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel size="sm" className="h-8 text-xs cursor-pointer">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              size="sm"
              className="h-8 text-xs cursor-pointer"
              onClick={() => {
                setConfirmDeleteOpen(false);
                void g.deleteSelected();
              }}
            >
              Delete template
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    )}
    </>
  );
}
