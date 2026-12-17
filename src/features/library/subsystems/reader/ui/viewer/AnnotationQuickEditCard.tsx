'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Check,
  MoreHorizontal,
  Plus,
  StickyNote,
  Tag,
  Trash2,
  Underline,
  X,
  Loader2,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/shared/components/ui/dropdown-menu';
import type {
  ReaderAnnotation,
  ActiveHighlightTooltipState,
} from '@/features/library/subsystems/reader/types/reader.types';
import {
  ANNOTATION_PALETTE_COLORS,
  DEFAULT_ANNOTATION_COLOR,
  getNumberField,
} from '@/features/library/subsystems/reader/core/reader.view-model';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Textarea } from '@/shared/components/ui/textarea';

interface AnnotationQuickEditCardProps {
  tooltip: ActiveHighlightTooltipState;
  visiblePage: number;
  onUpdateAnnotation?: (
    annotationId: string,
    expectedVersion: number | undefined,
    dto: {
      color?: string;
      comment?: string;
      tags?: string[];
      type?: 'highlight' | 'underline' | 'note' | 'text' | 'rect' | 'area';
    },
  ) => Promise<unknown>;
  onDeleteAnnotation?: (annotation: ReaderAnnotation) => void;
  onAddToNote?: (text: string, pageNumber?: number, annotationId?: string) => void;
  onAskAi?: (selectedText: string, pageNumber?: number) => void;
  onUpdateTooltip: React.Dispatch<React.SetStateAction<ActiveHighlightTooltipState | null>>;
  onClose: () => void;
}

export function AnnotationQuickEditCard({
  tooltip,
  visiblePage,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onAddToNote,
  onUpdateTooltip,
  onClose,
}: AnnotationQuickEditCardProps) {
  const [tooltipComment, setTooltipComment] = useState<string>(tooltip.comment || '');
  const [tagsList, setTagsList] = useState<string[]>(() => tooltip.ann.tags || []);
  const [isEditingComment, setIsEditingComment] = useState<boolean>(Boolean(tooltip.comment));
  const [isTagsExpanded, setIsTagsExpanded] = useState<boolean>(
    Boolean(tooltip.ann.tags && tooltip.ann.tags.length > 0),
  );
  const [isAddingTag, setIsAddingTag] = useState<boolean>(false);
  const [newTagInput, setNewTagInput] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const commentTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const tagsKey = (tooltip.ann.tags || []).join('\u0000');
  const syncKey = `${tooltip.id}::${tooltip.comment ?? ''}::${tagsKey}`;
  const [prevSyncKey, setPrevSyncKey] = useState(syncKey);
  if (prevSyncKey !== syncKey) {
    setPrevSyncKey(syncKey);
    setTooltipComment(tooltip.comment || '');
    setTagsList(tooltip.ann.tags || []);
    setIsEditingComment(Boolean(tooltip.comment));
    setIsTagsExpanded(Boolean(tooltip.ann.tags && tooltip.ann.tags.length > 0));
  }

  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      if (cardRef.current?.contains(target)) return;
      if (target.closest('[data-radix-popper-content-wrapper]')) return;
      onClose();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const latestVersionRef = useRef<number | undefined>(tooltip.ann.version);
  useEffect(() => {
    latestVersionRef.current = tooltip.ann.version;
  }, [tooltip.ann.version]);

  const persistChanges = async (commentVal: string, tagsVal: string[]) => {
    const targetAnn = tooltip.ann;
    const trimmed = commentVal.trim();
    const commentUnchanged = (targetAnn.comment || '') === trimmed;
    const prevTags = targetAnn.tags || [];
    const tagsUnchanged =
      prevTags.length === tagsVal.length &&
      prevTags.every((t, idx) => t === tagsVal[idx]);

    if (commentUnchanged && tagsUnchanged) return;

    setIsSaving(true);
    const expectedVersion = latestVersionRef.current ?? targetAnn.version;
    let nextVersion =
      typeof expectedVersion === 'number' ? expectedVersion + 1 : undefined;
    const runPersistUpdate = async (): Promise<void> => {
      if (onUpdateAnnotation) {
        const updated = await onUpdateAnnotation(
          targetAnn.id,
          expectedVersion,
          { comment: trimmed, tags: tagsVal },
        );
        const updatedVer = getNumberField(updated, 'version');
        if (updatedVer !== undefined) nextVersion = updatedVer;
      }
      if (nextVersion !== undefined) {
        latestVersionRef.current = nextVersion;
      }
      onUpdateTooltip((prev) =>
        prev
          ? {
              ...prev,
              comment: trimmed,
              ann: {
                ...prev.ann,
                comment: trimmed,
                tags: tagsVal,
                ...(nextVersion !== undefined ? { version: nextVersion } : {}),
              },
            }
          : null,
      );
    };
    try {
      await runPersistUpdate();
    } catch (_err) {
      // Keep draft intact on transient error
    } finally {
      setIsSaving(false);
    }
  };

  const handleCardCommentSave = async () => {
    await persistChanges(tooltipComment, tagsList);
    if (!tooltipComment.trim()) {
      setIsEditingComment(false);
    }
  };

  const handleAddTag = async () => {
    const cleaned = newTagInput.replace(/^#+/, '').trim();
    if (!cleaned) {
      setIsAddingTag(false);
      return;
    }
    if (!tagsList.includes(cleaned)) {
      const nextTags = [...tagsList, cleaned];
      setTagsList(nextTags);
      setNewTagInput('');
      await persistChanges(tooltipComment, nextTags);
    } else {
      setNewTagInput('');
    }
    setIsAddingTag(false);
  };

  const handleRemoveTag = async (tagToRemove: string) => {
    const nextTags = tagsList.filter((t) => t !== tagToRemove);
    setTagsList(nextTags);
    await persistChanges(tooltipComment, nextTags);
    if (nextTags.length === 0) {
      setIsTagsExpanded(false);
    }
  };

  const handleCardColorChange = async (colorHex: string) => {
    const targetAnn = tooltip.ann;
    const prevColor = tooltip.color;
    onUpdateTooltip((prev) => (prev ? { ...prev, color: colorHex } : null));
    if (onUpdateAnnotation) {
      const expectedVersion = latestVersionRef.current ?? targetAnn.version;
      try {
        const updated = await onUpdateAnnotation(
          targetAnn.id,
          expectedVersion,
          { color: colorHex },
        );
        const updatedVer = getNumberField(updated, 'version');
        const nextVersion =
          updatedVer !== undefined
            ? updatedVer
            : typeof expectedVersion === 'number'
              ? expectedVersion + 1
              : undefined;
        if (nextVersion !== undefined) {
          latestVersionRef.current = nextVersion;
        }
        onUpdateTooltip((prev) =>
          prev
            ? {
                ...prev,
                color: colorHex,
                ann: {
                  ...prev.ann,
                  color: colorHex,
                  ...(nextVersion !== undefined ? { version: nextVersion } : {}),
                },
              }
            : null,
        );
      } catch (_err) {
        // Revert only if no newer color change has superseded this request
        onUpdateTooltip((prev) =>
          prev && prev.color === colorHex ? { ...prev, color: prevColor } : prev,
        );
      }
    }
  };

  const handleToggleAnnotationType = async () => {
    const targetAnn = tooltip.ann;
    const currentType = targetAnn.type || 'highlight';
    const nextType: 'highlight' | 'underline' =
      currentType === 'underline' ? 'highlight' : 'underline';
    if (onUpdateAnnotation) {
      const expectedVersion = latestVersionRef.current ?? targetAnn.version;
      const runToggleType = async (): Promise<void> => {
        const updated = await onUpdateAnnotation(targetAnn.id, expectedVersion, {
          type: nextType,
        });
        const updatedVer = getNumberField(updated, 'version');
        const nextVersion =
          updatedVer !== undefined
            ? updatedVer
            : typeof expectedVersion === 'number'
              ? expectedVersion + 1
              : undefined;
        if (nextVersion !== undefined) {
          latestVersionRef.current = nextVersion;
        }
        onUpdateTooltip((prev) =>
          prev
            ? {
                ...prev,
                ann: {
                  ...prev.ann,
                  type: nextType,
                  ...(nextVersion !== undefined ? { version: nextVersion } : {}),
                },
              }
            : null,
        );
      };
      try {
        await runToggleType();
      } catch (_err) {
        // Update mutation displays centralized toast on failure
      }
    }
  };

  const handleAddToNoteAction = () => {
    if (onAddToNote) {
      const text = tooltip.quote || tooltipComment || tooltip.comment || '';
      onAddToNote(text, pageNumber, tooltip.ann.id);
    }
  };

  const typeBadgeLetter = (() => {
    const t = tooltip.ann.type || 'highlight';
    if (t === 'underline') return 'U';
    if (t === 'note') return 'N';
    return 'A';
  })();

  const pageNumber =
    tooltip.ann.pageNumber ||
    (tooltip.ann.pageIndex !== undefined
      ? tooltip.ann.pageIndex + 1
      : visiblePage);
  const displayPageLabel = tooltip.ann.pageLabel?.trim() || String(pageNumber);

  return (
    <div
      ref={cardRef}
      className="absolute z-50 rounded-lg border border-border bg-popover text-popover-foreground shadow-raised-200 text-12 select-none w-64 max-w-[90vw] animate-in fade-in zoom-in-95 duration-100 font-sans"
      style={{ top: `${tooltip.top}px`, left: `${tooltip.left}px` }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* 1. Header: [Type Icon] Page X  ... (Options Menu) */}
      <div className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="size-4 rounded-xs flex items-center justify-center text-10 font-semibold border shrink-0 transition-colors"
            style={{
              color: tooltip.color,
              borderColor: `${tooltip.color}90`,
              backgroundColor: `${tooltip.color}15`,
            }}
          >
            {typeBadgeLetter}
          </span>
          <span className="text-12 font-medium text-foreground truncate">
            Page {displayPageLabel}
          </span>
          {isSaving && (
            <Loader2 className="size-2.5 animate-spin text-muted-foreground ml-1" />
          )}
        </div>

        {/* ... More Options Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost"
              type="button"
              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-muted size-6 rounded-md flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
              aria-label="More options"
            >
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48 text-12 font-sans">
            {onAddToNote && (
              <>
                <DropdownMenuItem
                  onClick={handleAddToNoteAction}
                  className="gap-2 cursor-pointer"
                >
                  <StickyNote className="size-3.5 text-foreground" />
                  <span>Add to Note</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </>
            )}

            {/* Color Palette (8 Academic Highlight Colors with Checkmark on Active) */}
            {ANNOTATION_PALETTE_COLORS.map((c) => {
              const isSelected =
                (tooltip.color || DEFAULT_ANNOTATION_COLOR).toLowerCase() ===
                c.hex.toLowerCase();
              return (
                <DropdownMenuItem
                  key={c.id}
                  onClick={() => handleCardColorChange(c.hex)}
                  className="flex items-center justify-between cursor-pointer py-1"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="size-3.5 rounded-sm shrink-0 border border-black/15 dark:border-white/20"
                      style={{ backgroundColor: c.hex }}
                    />
                    <span className="truncate">{c.label}</span>
                  </div>
                  {isSelected && (
                    <Check className="size-3.5 text-foreground shrink-0" />
                  )}
                </DropdownMenuItem>
              );
            })}

            <DropdownMenuSeparator />

            {/* Convert between Highlight and Underline */}
            {(tooltip.ann.type === 'highlight' ||
              !tooltip.ann.type ||
              tooltip.ann.type === 'underline') && (
              <DropdownMenuItem
                onClick={handleToggleAnnotationType}
                className="gap-2 cursor-pointer"
              >
                <Underline className="size-3.5 text-foreground" />
                <span>
                  {tooltip.ann.type === 'underline'
                    ? 'Convert to Highlight'
                    : 'Convert to Underline'}
                </span>
              </DropdownMenuItem>
            )}

            {onDeleteAnnotation && (
              <DropdownMenuItem
                onClick={() => {
                  onDeleteAnnotation(tooltip.ann);
                  onClose();
                }}
                className="gap-2 cursor-pointer text-destructive focus:text-destructive"
              >
                <Trash2 className="size-3.5" />
                <span>Delete</span>
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* 2. Comment Area */}
      <div className="px-3 py-1">
        {isEditingComment || tooltipComment ? (
          <Textarea
            ref={commentTextareaRef}
            autoFocus={isEditingComment && !tooltipComment}
            rows={1}
            placeholder="Add comment..."
            value={tooltipComment}
            onChange={(e) => setTooltipComment(e.target.value)}
            onBlur={handleCardCommentSave}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                void handleCardCommentSave();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                setTooltipComment(tooltip.ann.comment || '');
                setIsEditingComment(false);
              }
            }}
            className="field-sizing-fixed min-h-0 block text-[length:inherit] dark:bg-background w-full text-12 p-1.5 rounded border border-border/80 bg-background text-foreground resize-none focus:outline-none focus:ring-1 focus:ring-primary leading-relaxed"
          />
        ) : (
          <Button variant="ghost"
            type="button"
            onClick={() => setIsEditingComment(true)}
            className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent text-12 text-muted-foreground hover:text-foreground text-left py-1 cursor-pointer transition-colors block w-full"
          >
            Add comment
          </Button>
        )}
      </div>

      {/* 3. Tags Area */}
      <div className="px-3 pb-2.5 pt-1 border-t border-border-subtle/50 mt-1">
        {!isTagsExpanded && tagsList.length === 0 ? (
          <Button variant="ghost"
            type="button"
            onClick={() => {
              setIsTagsExpanded(true);
              setIsAddingTag(true);
            }}
            className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent text-11 text-muted-foreground hover:text-foreground flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <span>Add tags...</span>
          </Button>
        ) : (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-11 text-muted-foreground">
              <div className="flex items-center gap-1">
                <Tag className="size-3 text-warning" />
                <span>
                  {tagsList.length} {tagsList.length === 1 ? 'Tag' : 'Tags'}
                </span>
              </div>
              {!isAddingTag && (
                <Button variant="ghost"
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setIsAddingTag(true)}
                  className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-muted size-4.5 rounded hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                  title="Add tag"
                >
                  <Plus className="size-3" />
                </Button>
              )}
            </div>

            {tagsList.length > 0 && (
              <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                {tagsList.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-10 bg-muted text-foreground border border-border/60"
                  >
                    <span>{tag}</span>
                    <Button variant="ghost"
                      type="button"
                      onClick={() => handleRemoveTag(tag)}
                      className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:text-destructive cursor-pointer"
                    >
                      <X className="size-2.5" />
                    </Button>
                  </span>
                ))}
              </div>
            )}

            {isAddingTag && (
              <div className="flex items-center gap-1 pt-0.5">
                <Tag className="size-3 text-muted-foreground shrink-0" />
                <Input
                  type="text"
                  autoFocus
                  placeholder="Tag name..."
                  value={newTagInput}
                  onChange={(e) => setNewTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleAddTag();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      e.stopPropagation();
                      setIsAddingTag(false);
                      setNewTagInput('');
                      if (tagsList.length === 0) {
                        setIsTagsExpanded(false);
                      }
                    }
                  }}
                  onBlur={() => {
                    if (newTagInput.trim()) {
                      void handleAddTag();
                    } else {
                      setIsAddingTag(false);
                      if (tagsList.length === 0) {
                        setIsTagsExpanded(false);
                      }
                    }
                  }}
                  className="h-auto w-auto flex-1 text-11 px-1.5 py-0.5 rounded border border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
