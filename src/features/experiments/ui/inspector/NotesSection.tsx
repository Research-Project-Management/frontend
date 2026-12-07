'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { cn } from '@/shared/lib/utils';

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
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const prevWidthRef = useRef<number>(0);

  const adjustHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(56, el.scrollHeight)}px`;
  }, []);

  useEffect(() => {
    adjustHeight();
  }, [draft, adjustHeight]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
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
      <p className="text-12 text-foreground whitespace-pre-wrap leading-relaxed">
        {notes?.trim() || emptyText}
      </p>
    );
  }

  const commit = () => {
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
      <textarea
        ref={textareaRef}
        rows={2}
        value={draft}
        aria-label={ariaLabel}
        placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault();
            commit();
            textareaRef.current?.blur();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            setDraft(notes ?? '');
            textareaRef.current?.blur();
          }
        }}
        className="w-full p-2 rounded-md border-0 bg-transparent font-sans text-12 leading-relaxed text-foreground placeholder:text-12 placeholder:text-muted-foreground resize-none overflow-hidden outline-none focus:outline-none focus:ring-0 break-words select-text"
      />
    </div>
  );
}
