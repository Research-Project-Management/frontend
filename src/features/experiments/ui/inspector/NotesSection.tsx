'use client';

import React, { useState } from 'react';
import { Button } from '@/shared/components/ui/button';
import { Textarea } from '@/shared/components/ui/textarea';

interface NotesSectionProps {
  notes: string | null;
  canEdit: boolean;
  onSaveNotes: (notes: string | null) => void;
}

export function NotesSection({
  notes,
  canEdit,
  onSaveNotes,
}: NotesSectionProps) {
  const [draft, setDraft] = useState(notes ?? '');
  const isDirty = draft.trim() !== (notes ?? '').trim();

  if (!canEdit) {
    return (
      <p className="text-12 text-foreground whitespace-pre-wrap leading-relaxed">
        {notes?.trim() || 'No research notes recorded.'}
      </p>
    );
  }

  const commit = () => {
    if (!isDirty) return;
    onSaveNotes(draft.trim() ? draft.trim() : null);
  };

  return (
    <div className="space-y-2">
      <Textarea
        rows={4}
        value={draft}
        aria-label="Run research notes"
        placeholder="Add observations, anomalies, or links to manuscript sections..."
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        className="text-12 leading-relaxed bg-background border-border resize-y"
      />
      {isDirty && (
        <div className="flex justify-end">
          <Button
            type="button"
            size="sm"
            onClick={commit}
            className="h-7 px-2.5 text-12 font-medium rounded-md shadow-none cursor-pointer"
          >
            Save note
          </Button>
        </div>
      )}
    </div>
  );
}
