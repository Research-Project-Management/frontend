'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { cn } from '@/shared/lib/utils';
import { Textarea } from '@/shared/components/ui/textarea';

interface NotesSectionProps {
  notes: string | null;
  canEdit: boolean;
  onSaveNotes: (notes: string | null) => void;
  placeholder?: string;
  ariaLabel?: string;
  emptyText?: string;
}

export function NotesSection({
  notes,
  canEdit,
  onSaveNotes,
  placeholder = 'Add note...',
  ariaLabel = 'Run research notes',
  emptyText = 'No research notes recorded.',
}: NotesSectionProps) {
  const [draft, setDraft] = useState(notes ?? '');
  const [prevNotes, setPrevNotes] = useState(notes);
  const [isFocused, setIsFocused] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const prevWidthRef = useRef<number>(0);
  const skipNextBlurRef = useRef(false);

  if (notes !== prevNotes) {
    setPrevNotes(notes);
    if (!isFocused) {
      setDraft(notes ?? '');
    }
  }

  const adjustHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const maxPx = isFocused ? 220 : 88;
    el.style.height = `${Math.min(maxPx, Math.max(54, el.scrollHeight))}px`;
  }, [isFocused]);

  useEffect(() => {
    if (draft.length >= 0) {
      adjustHeight();
    }
  }, [adjustHeight, draft]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const currentWidth = Math.round(entry.contentRect.width);
      if (currentWidth > 0 && Math.abs(currentWidth - prevWidthRef.current) >= 1) {
        prevWidthRef.current = currentWidth;
        adjustHeight();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [adjustHeight]);

  if (!canEdit) {
    return (
      <p className="text-12 text-foreground whitespace-pre-wrap leading-relaxed max-h-24 overflow-y-auto">
        {notes?.trim() || emptyText}
      </p>
    );
  }

  const commit = () => {
    setIsFocused(false);
    const trimmed = draft.trim();
    if (trimmed === (notes ?? '').trim()) return;
    onSaveNotes(trimmed ? trimmed : null);
  };

  return (
    <div
      className={cn(
        'rounded-md border border-border bg-background transition-colors',
        'focus-within:border-primary focus-within:ring-1 focus-within:ring-ring',
      )}
    >
      <Textarea
        ref={textareaRef}
        rows={2}
        value={draft}
        aria-label={ariaLabel}
        placeholder={placeholder}
        onFocus={() => setIsFocused(true)}
        onChange={(e) => {
          setDraft(e.target.value);
          adjustHeight();
        }}
        onBlur={() => {
          setIsFocused(false);
          if (skipNextBlurRef.current) {
            skipNextBlurRef.current = false;
            return;
          }
          commit();
        }}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault();
            skipNextBlurRef.current = true;
            commit();
            textareaRef.current?.blur();
            queueMicrotask(() => {
              skipNextBlurRef.current = false;
            });
          } else if (e.key === 'Escape') {
            e.preventDefault();
            skipNextBlurRef.current = true;
            setIsFocused(false);
            setDraft(notes ?? '');
            if (textareaRef.current) {
              textareaRef.current.value = notes ?? '';
              adjustHeight();
              textareaRef.current.blur();
            }
            queueMicrotask(() => {
              skipNextBlurRef.current = false;
            });
          }
        }}
        className="field-sizing-fixed min-h-0 block rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] w-full p-2 rounded-md border-0 bg-transparent font-sans text-12 leading-relaxed text-foreground placeholder:text-12 placeholder:text-muted-foreground resize-none overflow-y-auto outline-none focus:outline-none focus:ring-0 break-words select-text"
      />
    </div>
  );
}
