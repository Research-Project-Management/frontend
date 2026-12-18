'use client';

import React, { useState, useMemo } from 'react';
import {
  Loader2,
  Tag,
  Search,
  X,
  Check,
  ChevronDown,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/shared/components/ui/dialog';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { cn } from '@/shared/lib/utils';
import { usePageActions } from '@/features/pages/hooks/use-page';
import {
  WRITING_DOCUMENT_TYPE_LABELS,
  WRITING_DOCUMENT_TYPE_UNCLASSIFIED_LABEL,
  type Page,
  type PageLabelItem,
  type PageStatus,
  type WritingDocumentType,
} from '@/features/pages/types/page.types';
import { Textarea } from '@/shared/components/ui/textarea';

interface EditModalProps {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  page: Page | null;
  spaceId: string;
  labels?: PageLabelItem[];
}

type EditablePageStatus = PageStatus;

const EDITABLE_PAGE_STATUSES: readonly EditablePageStatus[] = ['draft', 'ready', 'archived'];

const STATUS_CONFIG: Record<EditablePageStatus, { label: string; color: string }> = {
  draft: {
    label: 'Draft',
    color: 'var(--warning)',
  },
  ready: {
    label: 'Ready',
    color: 'var(--success)',
  },
  archived: {
    label: 'Archived',
    color: 'var(--muted-foreground)',
  },
};

export function EditModal({
  isOpen,
  setIsOpen,
  page,
  spaceId,
  labels = [],
}: EditModalProps) {
  const { savePage } = usePageActions();
  const [title, setTitle] = useState(() => page?.title || '');
  const [status, setStatus] = useState<EditablePageStatus>(() =>
    page?.status === 'archived' || page?.status === 'ready' ? page.status : 'draft',
  );
  const [documentType, setDocumentType] = useState<WritingDocumentType | null>(
    () => page?.documentType ?? null,
  );
  const [description, setDescription] = useState(() => page?.description || '');
  const [selectedLabelIds, setSelectedLabelIds] = useState<string[]>(() =>
    (page?.labels || [])
      .map((l) => {
        if (typeof l !== 'string') return l.id;
        const matched = labels.find(
          (item) => item.id === l || item.name.toLowerCase() === l.toLowerCase(),
        );
        return matched?.id ?? l;
      })
      .filter(Boolean),
  );
  const [labelSearch, setLabelSearch] = useState('');
  const [isLabelPopoverOpen, setIsLabelPopoverOpen] = useState(false);
  const [isStatusPopoverOpen, setIsStatusPopoverOpen] = useState(false);

  const isSaving = savePage.isPending;

  const filteredLabels = useMemo(() => {
    if (!labelSearch.trim()) return labels;
    const q = labelSearch.toLowerCase().trim();
    return labels.filter((l) => l.name.toLowerCase().includes(q));
  }, [labels, labelSearch]);

  const selectedLabels = useMemo(() => {
    const selectedSet = new Set(selectedLabelIds);
    return labels.filter((l) => selectedSet.has(l.id));
  }, [labels, selectedLabelIds]);

  const handleToggleLabel = (labelId: string) => {
    setSelectedLabelIds((prev) =>
      prev.includes(labelId) ? prev.filter((id) => id !== labelId) : [...prev, labelId]
    );
  };

  const handleSave = async () => {
    if (!page || !title.trim() || isSaving) return;

    const persistEdits = async () => {
      await savePage.mutateAsync({
        pageId: page.id,
        spaceId: spaceId || undefined,
        title: title.trim(),
        status,
        documentType,
        description: description.trim(),
        labelIds: selectedLabelIds,
      });
      setIsOpen(false);
    };
    try {
      await persistEdits();
    } catch (_err) {
      // Error toast is handled by usePageActions.savePage
    }
  };

  const currentStatusConfig = STATUS_CONFIG[status] || STATUS_CONFIG.draft;

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="sm:max-w-[480px] rounded-md p-5 gap-4 shadow-raised-200 border-border/80">
        <DialogHeader className="pb-1">
          <DialogTitle className="text-16 font-semibold tracking-tight text-foreground">
            Edit page
          </DialogTitle>
          <DialogDescription className="sr-only">
            Edit page properties, status, and labels.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          {/* Page Title */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-page-title" className="text-12 font-medium text-foreground">
              Page title <span className="text-destructive">*</span>
            </Label>
            <Input
              id="edit-page-title"
              placeholder="Page title..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
              className="h-8 text-13 rounded-md shadow-none focus-visible:ring-1 focus-visible:ring-ring"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && title.trim() && !isSaving) {
                  e.preventDefault();
                  void handleSave();
                }
              }}
            />
          </div>

          {/* Description */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-page-desc" className="text-12 font-medium text-foreground">
              Description
            </Label>
            <Textarea
              id="edit-page-desc"
              rows={3}
              placeholder="Add a brief description or abstract notes for this page..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full text-13 rounded-md border border-border bg-background p-2.5 text-foreground placeholder:text-muted-foreground outline-none focus:ring-1 focus:ring-ring resize-none leading-relaxed"
            />
          </div>

          {/* Property Pills Toolbar (Status & Labels) */}
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap py-0.5">
            {/* Status Popover */}
            <Popover open={isStatusPopoverOpen} onOpenChange={setIsStatusPopoverOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className={cn(
                    'h-7 px-2.5 text-12 font-normal rounded-md border border-border bg-background hover:bg-muted text-foreground flex items-center gap-1.5 cursor-pointer transition-colors shadow-none shrink-0 relative before:absolute before:-inset-1.5 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring',
                    isStatusPopoverOpen && 'bg-muted border-border'
                  )}
                >
                  <span
                    className="size-2 rounded-full shrink-0"
                    style={{ backgroundColor: currentStatusConfig.color }}
                  />
                  <span>{currentStatusConfig.label}</span>
                  <ChevronDown className="size-3 text-foreground/50 shrink-0 ml-0.5" />
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                side="bottom"
                sideOffset={4}
                className="w-44 p-1 rounded-md border border-border bg-popover flex flex-col shadow-overlay"
              >
                {EDITABLE_PAGE_STATUSES.map((st) => {
                  const cfg = STATUS_CONFIG[st];
                  const isSelected = status === st;
                  return (
                    <Button variant="ghost"
                      key={st}
                      type="button"
                      onClick={() => {
                        setStatus(st);
                        setIsStatusPopoverOpen(false);
                      }}
                      className={cn(
                        'h-auto gap-0 font-normal whitespace-normal text-inherit w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-12 transition-colors hover:bg-muted/60 cursor-pointer select-none text-left relative before:absolute before:-inset-0.5 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none',
                        isSelected && 'bg-muted font-medium'
                      )}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="size-2 rounded-full shrink-0"
                          style={{ backgroundColor: cfg.color }}
                        />
                        <span className="text-foreground">{cfg.label}</span>
                      </div>
                      {isSelected && (
                        <Check className="size-3.5 text-foreground shrink-0" strokeWidth={1.75} />
                      )}
                    </Button>
                  );
                })}
              </PopoverContent>
            </Popover>

            {/* Labels Popover */}
            <Popover open={isLabelPopoverOpen} onOpenChange={setIsLabelPopoverOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className={cn(
                    'h-7 px-2.5 text-12 font-normal rounded-md border border-border bg-background hover:bg-muted text-foreground flex items-center gap-1.5 cursor-pointer transition-colors shadow-none shrink-0 relative before:absolute before:-inset-1.5 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring',
                    isLabelPopoverOpen && 'bg-muted border-border'
                  )}
                  title="Labels"
                >
                  <Tag className="size-3.5 text-muted-foreground shrink-0" />
                  <span>Labels</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                side="bottom"
                sideOffset={4}
                className="w-56 p-1.5 rounded-md border border-border bg-popover flex flex-col shadow-overlay text-foreground overflow-hidden"
              >
                <div className="flex items-center gap-1.5 px-2 py-1 rounded-md border border-border bg-background mb-1">
                  <Search className="size-3.5 text-muted-foreground shrink-0 pointer-events-none" />
                  <Input
                    type="text"
                    placeholder="Search labels..."
                    value={labelSearch}
                    onChange={(e) => setLabelSearch(e.target.value)}
                    className="h-auto min-w-0 rounded-none border-0 px-0 py-0 shadow-none w-full bg-transparent text-12 outline-none focus-visible:ring-0 focus-visible:outline-none placeholder:text-muted-foreground text-foreground"
                    autoFocus
                  />
                  {labelSearch && (
                    <Button variant="ghost" size="icon"
                      type="button"
                      onClick={() => setLabelSearch('')}
                      className="size-auto text-muted-foreground hover:text-foreground cursor-pointer p-0.5 rounded-sm relative before:absolute before:-inset-2 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring"
                      aria-label="Clear search"
                    >
                      <X className="size-3" />
                    </Button>
                  )}
                </div>

                <div
                  className="space-y-0.5 max-h-52 overflow-y-auto pl-0.5 pr-0.5 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-border [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-muted-foreground/40 [&::-webkit-scrollbar-button]:hidden"
                  style={{ scrollbarWidth: 'thin', scrollbarColor: 'var(--border) transparent' }}
                >
                  {filteredLabels.length === 0 ? (
                    <div className="py-2.5 text-center text-12 text-muted-foreground">
                      {labels.length === 0 ? 'No labels available' : 'No labels found'}
                    </div>
                  ) : (
                    filteredLabels.map((label) => {
                      const isSelected = selectedLabelIds.includes(label.id);
                      const color = label.color || 'var(--primary)';
                      return (
                        <Button variant="ghost"
                          key={label.id}
                          type="button"
                          onClick={() => handleToggleLabel(label.id)}
                          className={cn(
                            'h-auto gap-0 font-normal whitespace-normal text-inherit w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-12 transition-colors hover:bg-muted/60 cursor-pointer select-none text-left relative before:absolute before:-inset-0.5 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none',
                            isSelected && 'bg-muted/60 font-medium'
                          )}
                        >
                          <div className="flex items-center gap-2 truncate min-w-0">
                            <span
                              className="size-2 rounded-full shrink-0"
                              style={{ backgroundColor: color }}
                            />
                            <span className="truncate text-foreground">{label.name}</span>
                          </div>
                          {isSelected && (
                            <Check className="size-3.5 text-foreground shrink-0 ml-auto" strokeWidth={1.75} />
                          )}
                        </Button>
                      );
                    })
                  )}
                </div>
              </PopoverContent>
            </Popover>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-writing-document-type" className="text-12 font-medium text-foreground">
              Document type
            </Label>
            <select
              id="edit-writing-document-type"
              value={documentType ?? ''}
              onChange={(event) =>
                setDocumentType((event.target.value || null) as WritingDocumentType | null)
              }
              className="h-8 rounded-md border border-border bg-background px-2.5 text-13 text-foreground outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="">{WRITING_DOCUMENT_TYPE_UNCLASSIFIED_LABEL}</option>
              {Object.entries(WRITING_DOCUMENT_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>

          {/* Selected Label Chips (below toolbar) */}
          {selectedLabels.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {selectedLabels.map((label) => {
                const color = label.color || 'var(--primary)';
                return (
                  <span
                    key={label.id}
                    className="inline-flex items-center gap-1.5 h-6 pl-2 pr-1 rounded-md text-12 font-medium border shrink-0 transition-colors"
                    style={{
                      backgroundColor: `color-mix(in srgb, ${color} 8%, transparent)`,
                      borderColor: `color-mix(in srgb, ${color} 20%, transparent)`,
                      color: color,
                    }}
                  >
                    <span className="size-1.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                    <span className="truncate max-w-[140px]">{label.name}</span>
                    <Button variant="ghost" size="icon"
                      type="button"
                      onClick={() => handleToggleLabel(label.id)}
                      className="p-0 size-3.5 rounded-sm flex items-center justify-center hover:bg-foreground/10 transition-colors cursor-pointer ml-0.5 relative before:absolute before:-inset-2 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                      title={`Remove ${label.name}`}
                      aria-label={`Remove ${label.name}`}
                    >
                      <X className="size-2.5" />
                    </Button>
                  </span>
                );
              })}
            </div>
          )}
        </div>

        <DialogFooter className="mt-2 flex flex-row items-center justify-end gap-2.5 sm:gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsOpen(false)}
            disabled={isSaving}
            className="h-8 text-12 px-3 rounded-md shadow-none cursor-pointer relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring"
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSave}
            disabled={!title.trim() || isSaving}
            className="h-8 text-12 px-3 rounded-md shadow-none cursor-pointer font-medium relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring"
          >
            {isSaving ? (
              <>
                <Loader2 className="mr-1.5 size-3.5 animate-spin motion-reduce:animate-none" />
                Saving...
              </>
            ) : (
              'Save changes'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default EditModal;
