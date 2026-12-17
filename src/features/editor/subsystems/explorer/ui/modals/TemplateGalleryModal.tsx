'use client';

/**
 * TemplateGalleryModal.tsx
 *
 * Unified Academic & Custom LaTeX Page Template Gallery.
 */

import React, { useState } from 'react';
import {
  ArrowLeft,
  Code2,
  FileArchive,
  Loader2,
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
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { cn } from '@/shared/lib/utils';
import { useTemplateGallery } from '../../hooks/useTemplateGallery';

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
  { id: 'cv', label: 'CVs' },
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
        className="w-[calc(100vw-1.5rem)] sm:max-w-4xl max-h-[90dvh] h-[85dvh] sm:h-[600px] flex flex-col gap-0 p-0 overflow-hidden rounded-md bg-background border border-border shadow-raised-200 text-foreground select-none"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-border shrink-0">
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight shrink-0">
            Template gallery
          </DialogTitle>

          <Button variant="ghost"
            type="button"
            onClick={() => handleOpenChange(false)}
            aria-label="Close template gallery"
            className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal relative before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden size-7 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
          >
            <X className="size-4" strokeWidth={1.5} />
          </Button>
        </div>
        <DialogDescription className="sr-only">
          Browse, preview, and instantiate LaTeX page templates
        </DialogDescription>

        {/* Mobile Category Horizontal Pill Strip (< md) */}
        <nav
          aria-label="Template categories"
          className="md:hidden flex items-center gap-1 px-3 py-2 border-b border-border bg-background overflow-x-auto scrollbar-none shrink-0"
        >
          {CATEGORIES.map((cat) => {
            const active = g.category === cat.id;
            return (
              <Button variant="ghost"
                key={cat.id}
                type="button"
                onClick={() => {
                  g.setCategory(cat.id);
                  g.setSelectedId(null);
                  setShowCodePreview(false);
                }}
                className={cn(
                  'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2.5', 'px-2.5 py-1 rounded-md text-12 font-medium shrink-0 transition-colors cursor-pointer',
                  active
                    ? 'bg-muted text-foreground'
                    : 'bg-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50',
                )}
              >
                {cat.label}
              </Button>
            );
          })}
        </nav>

        {/* 2-Column Body: Categories Sidebar + Clean Template Grid (or Source Preview) */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Column 1: Categories Sidebar */}
          <nav
            aria-label="Template categories"
            className="hidden md:flex w-44 bg-background border-r border-border p-2.5 flex-col gap-0.5 overflow-y-auto shrink-0"
          >
            {CATEGORIES.map((cat) => {
              const active = g.category === cat.id;
              return (
                <Button variant="ghost"
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    g.setCategory(cat.id);
                    g.setSelectedId(null);
                    setShowCodePreview(false);
                  }}
                  className={cn(
                    'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit justify-start has-[>svg]:px-2.5', 'w-full flex items-center px-2.5 py-1.5 rounded-md text-12 text-left cursor-pointer transition-colors',
                    active
                      ? 'bg-muted text-foreground font-medium'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/50',
                  )}
                >
                  <span className="truncate">{cat.label}</span>
                </Button>
              );
            })}
          </nav>

          {/* Column 2: Template Grid OR On-Demand Source Preview */}
          <div className="flex-1 flex flex-col min-w-0 bg-background overflow-hidden">
            {showCodePreview && g.selected ? (
              <>
                <div className="px-4 py-2.5 border-b border-border bg-background flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2 min-w-0 overflow-x-auto scrollbar-none">
                    <Button variant="outline"
                      type="button"
                      onClick={() => setShowCodePreview(false)}
                      className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-2 whitespace-normal inline-flex items-center gap-1 px-2 py-1 rounded-md text-11 font-medium text-foreground hover:bg-muted shrink-0 cursor-pointer border border-border bg-background"
                    >
                      <ArrowLeft className="size-3 shrink-0" />
                      <span>Back</span>
                    </Button>
                    <span className="text-12 font-medium text-foreground truncate">
                      {g.selected.name}
                    </span>
                    <span className="text-border">·</span>
                    {g.files.length > 0 ? (
                      g.files.map((f) => (
                        <Button variant="ghost"
                          key={f.path}
                          type="button"
                          onClick={() => g.setPreviewPath(f.path)}
                          className={cn(
                            'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2', 'px-2 py-0.5 rounded-sm text-11 font-mono transition-colors cursor-pointer shrink-0 border',
                            g.activeFile?.path === f.path
                              ? 'bg-background text-foreground font-medium border-border'
                              : 'bg-transparent text-muted-foreground hover:text-foreground border-transparent',
                          )}
                        >
                          {f.path}
                        </Button>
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

                <div className="flex-1 overflow-auto p-4 bg-muted/20 font-mono text-xs text-foreground leading-relaxed whitespace-pre select-text">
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
                    <WorkspaceEmptyState
                      isCompact
                      variant="search"
                      title="No templates found"
                      description="Try selecting another category."
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {g.items.map((tpl) => {
                      const isSelected = g.selected?.id === tpl.id;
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
                            if (e.target !== e.currentTarget) return;
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              g.setSelectedId(tpl.id);
                            }
                          }}
                          className={cn(
                            'group text-left p-3.5 rounded-md border transition-colors cursor-pointer flex flex-col gap-1.5 outline-none focus-visible:ring-1 focus-visible:ring-ring',
                            isSelected
                              ? 'border-foreground/30 bg-muted/60'
                              : 'border-border bg-background hover:bg-muted/40',
                          )}
                        >
                          <div className="flex items-start justify-between gap-2 min-w-0">
                            <div className="text-13 font-medium text-foreground truncate">
                              {tpl.name}
                            </div>
                            <Button variant="ghost"
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                g.setSelectedId(tpl.id);
                                setShowCodePreview(true);
                              }}
                              title="Preview source"
                              aria-label={`Preview ${tpl.name}`}
                              className={cn('px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal', 'size-6 -mr-1 -mt-0.5 rounded-md flex items-center justify-center shrink-0 text-muted-foreground hover:text-foreground hover:bg-muted transition-opacity cursor-pointer',
                                isSelected
                                  ? 'opacity-100'
                                  : 'opacity-0 group-hover:opacity-100 focus:opacity-100',
                              )}
                            >
                              <Code2 className="size-3.5" strokeWidth={1.75} />
                            </Button>
                          </div>
                          {tpl.description && (
                            <p className="text-11 text-muted-foreground line-clamp-2 leading-relaxed">
                              {tpl.description}
                            </p>
                          )}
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
        <div className="px-4 sm:px-5 py-3 border-t border-border bg-background flex items-center justify-end gap-2 shrink-0">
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
