'use client';

import React, { useState } from 'react';
import { Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { renderMarkdown } from '@/shared/components/markdown/render-markdown';

interface ProjectBriefCardProps {
  description: string;
  canEdit: boolean;
  isSaving: boolean;
  onSave: (nextDescription: string) => Promise<unknown>;
}

export function ProjectBriefCard({
  description,
  canEdit,
  isSaving,
  onSave,
}: ProjectBriefCardProps) {
  const [editing, setEditing] = useState(false);
  const safeDescription = description || '';
  const [draft, setDraft] = useState(safeDescription);

  const handleStartEdit = () => {
    setDraft(safeDescription);
    setEditing(true);
  };

  const handleSave = async () => {
    try {
      await onSave(draft.trim());
      setEditing(false);
      toast.success('Project brief updated');
    } catch (_err) {
      // Surface concise failure toast if update fails
      toast.error('Could not update project brief');
    }
  };

  return (
    <section
      aria-label="Project brief"
      className="rounded-md border border-border bg-card p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-13 font-semibold tracking-tight text-foreground">
          Project brief
        </h2>
        {canEdit && !editing && (
          <button
            type="button"
            onClick={handleStartEdit}
            aria-label="Edit project brief"
            title="Edit project brief"
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <Pencil className="size-3.5 shrink-0" aria-hidden="true" />
          </button>
        )}
      </div>

      {editing ? (
        <div className="space-y-2.5">
          <textarea
            aria-label="Project brief markdown"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !isSaving) {
                e.preventDefault();
                void handleSave();
              }
            }}
            rows={5}
            placeholder="Describe the research objective, methodology, and scope (Markdown supported)..."
            className="w-full rounded-md border border-border bg-background p-2.5 text-13 text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-1 focus-visible:ring-primary resize-y"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => setEditing(false)}
              className="h-7 px-2.5 rounded-md text-12 font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void handleSave()}
              className="h-7 px-3 rounded-md bg-primary text-primary-foreground text-12 font-medium hover:bg-primary/90 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {isSaving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      ) : safeDescription.trim() ? (
        <div className="prose prose-sm dark:prose-invert max-w-none text-13 text-foreground leading-relaxed">
          {renderMarkdown(safeDescription)}
        </div>
      ) : (
        <p className="text-12 text-muted-foreground">
          No research brief yet. Add the objective, methodology, or collaborator
          notes.
        </p>
      )}
    </section>
  );
}
