'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Plus,
  Highlighter,
  Underline,
  Strikethrough,
  StickyNote,
  Scan,
  PenTool,
  Type,
} from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import type { ReaderAnnotation } from '@/features/library/subsystems/reader/types/reader.types';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Textarea } from '@/shared/components/ui/textarea';

export function AnnotationCardCommentEditor({
  initialComment = '',
  initialTags = [],
  onSave,
  onCancel,
}: {
  initialComment?: string;
  initialTags?: string[];
  isSaving?: boolean;
  onSave: (comment: string, tags: string[]) => Promise<void>;
  onCancel: () => void;
}) {
  const [comment, setComment] = useState(initialComment);
  const [tags, setTags] = useState<string[]>(initialTags);
  const [isAddingTag, setIsAddingTag] = useState(false);
  const [newTagText, setNewTagText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    textareaRef.current?.focus();
    if (textareaRef.current) {
      textareaRef.current.selectionStart = textareaRef.current.value.length;
      textareaRef.current.selectionEnd = textareaRef.current.value.length;
    }
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onCancel();
    } else if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      void onSave(comment.trim(), tags);
    }
  };

  const handleTextareaBlur = (e: React.FocusEvent<HTMLTextAreaElement>) => {
    if (e.relatedTarget instanceof Node && containerRef.current?.contains(e.relatedTarget)) {
      return;
    }
    const trimmed = comment.trim();
    if (trimmed !== initialComment.trim() || tags.length !== initialTags.length) {
      void onSave(trimmed, tags);
    } else {
      onCancel();
    }
  };

  const handleAddTag = () => {
    const cleaned = newTagText.replace(/^#+/, '').trim();
    if (cleaned && !tags.includes(cleaned)) {
      const nextTags = [...tags, cleaned];
      setTags(nextTags);
      setNewTagText('');
      setIsAddingTag(false);
      void onSave(comment.trim(), nextTags);
      return;
    }
    setNewTagText('');
    setIsAddingTag(false);
  };

  const handleRemoveTag = (tagToRemove: string) => {
    const nextTags = tags.filter((t) => t !== tagToRemove);
    setTags(nextTags);
    void onSave(comment.trim(), nextTags);
  };

  return (
    <div
      ref={containerRef}
      onClick={(e) => e.stopPropagation()}
      className="space-y-1.5 mt-1 font-sans"
    >
      <Textarea
        ref={textareaRef}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={handleTextareaBlur}
        placeholder="Add comment..."
        rows={2}
        className="field-sizing-fixed min-h-0 block text-[length:inherit] dark:bg-background w-full resize-none bg-background p-1.5 rounded-md text-12 outline-none text-foreground leading-relaxed font-sans border border-border/80 focus:border-primary/80 focus:ring-1 focus:ring-primary/20 transition-colors placeholder:text-muted-foreground"
      />

      <div className="flex flex-wrap items-center gap-1">
        {tags.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-10 font-mono bg-muted/50 text-foreground border border-border/60"
          >
            <span>#{tag}</span>
            <Button variant="ghost"
              type="button"
              onClick={() => handleRemoveTag(tag)}
              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent text-muted-foreground hover:text-destructive cursor-pointer"
              aria-label={`Remove tag ${tag}`}
            >
              <X className="size-2.5" />
            </Button>
          </span>
        ))}

        {isAddingTag ? (
          <div className="inline-flex items-center gap-1">
            <Input
              type="text"
              autoFocus
              value={newTagText}
              onChange={(e) => setNewTagText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddTag();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setIsAddingTag(false);
                  setNewTagText('');
                }
              }}
              onBlur={handleAddTag}
              placeholder="Tag name..."
              className="h-auto w-20 bg-background text-10 font-mono px-1.5 py-0.5 rounded border border-border/80 outline-none focus:border-primary/80 focus:ring-1 focus:ring-primary/20"
            />
          </div>
        ) : (
          <Button variant="ghost"
            type="button"
            onClick={() => setIsAddingTag(true)}
            className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-1 text-inherit hover:bg-transparent hover:bg-muted/50 inline-flex items-center gap-0.5 text-10 text-muted-foreground hover:text-foreground cursor-pointer transition-colors py-0.5 px-1 rounded hover:bg-muted/50"
          >
            <Plus className="size-2.5" />
            <span>Add tag</span>
          </Button>
        )}
      </div>
    </div>
  );
}

export function renderAnnotationTypeIcon(
  type: ReaderAnnotation['type'] | undefined,
  color: string,
) {
  const iconProps = { className: 'size-3.5 shrink-0', strokeWidth: 1.75 };
  let Icon = Highlighter;
  if (type === 'underline') Icon = Underline;
  else if (type === 'strike' || type === 'strikethrough') Icon = Strikethrough;
  else if (type === 'note') Icon = StickyNote;
  else if (type === 'rect' || type === 'area' || type === 'image') Icon = Scan;
  else if (type === 'ink') Icon = PenTool;
  else if (type === 'text') Icon = Type;

  return (
    <span className="inline-flex items-center justify-center shrink-0" style={{ color }}>
      <Icon {...iconProps} />
    </span>
  );
}

export interface AnnotationsBottomSelectorDockProps {
  existingColors: Array<{ id: string; label: string; hex: string }>;
  existingTags: string[];
  selectedColor: string;
  selectedTag: string | null;
  onSelectColor: (color: string) => void;
  onSelectTag: (tag: string | null) => void;
}

export const AnnotationsBottomSelectorDock = React.memo(function AnnotationsBottomSelectorDock({
  existingColors,
  existingTags,
  selectedColor,
  selectedTag,
  onSelectColor,
  onSelectTag,
}: AnnotationsBottomSelectorDockProps) {
  if (existingColors.length === 0 && existingTags.length === 0) {
    return null;
  }

  return (
    <div className="border-t border-border bg-background p-2 space-y-1.5 shrink-0 text-11 font-sans">
      {existingColors.length >= 1 && (
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-10 font-medium text-muted-foreground">Colors:</span>
          <div className="flex items-center gap-1">
            {existingColors.map((c) => {
              const active = selectedColor.toLowerCase() === c.hex.toLowerCase();
              return (
                <Tooltip key={c.id}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => onSelectColor(active ? 'all' : c.hex)}
                      aria-label={`${c.label} (${active ? 'Active' : 'Filter by this color'})`}
                      className={cn(
                        'size-4 rounded-full border border-border transition-colors cursor-pointer relative',
                        active && 'ring-2 ring-primary ring-offset-1',
                      )}
                      style={{ backgroundColor: c.hex }}
                    />
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={6} className="text-11">
                    {c.label} {active ? '(Active)' : ''}
                  </TooltipContent>
                </Tooltip>
              );
            })}
            {selectedColor !== 'all' && (
              <Button variant="ghost"
                type="button"
                onClick={() => onSelectColor('all')}
                className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent text-10 text-muted-foreground hover:text-foreground cursor-pointer underline ml-1"
              >
                Clear
              </Button>
            )}
          </div>
        </div>
      )}

      {existingTags.length > 0 && (
        <div className="flex items-center gap-1 flex-wrap">
          <span className="text-10 font-medium text-muted-foreground">Labels:</span>
          <div className="flex items-center gap-1 flex-wrap">
            {existingTags.map((tag) => {
              const active = selectedTag === tag;
              return (
                <Button variant="ghost"
                  key={tag}
                  type="button"
                  onClick={() => onSelectTag(active ? null : tag)}
                  className={cn(
                    'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-1.5', 'px-1.5 py-0.5 rounded text-10 font-mono transition-colors cursor-pointer border',
                    active
                      ? 'bg-primary text-primary-foreground border-primary font-medium'
                      : 'bg-background border-border text-foreground hover:bg-muted',
                  )}
                >
                  #{tag}
                </Button>
              );
            })}
            {selectedTag && (
              <Button variant="ghost"
                type="button"
                onClick={() => onSelectTag(null)}
                className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent text-10 text-muted-foreground hover:text-foreground cursor-pointer underline ml-1"
              >
                Clear
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
});
