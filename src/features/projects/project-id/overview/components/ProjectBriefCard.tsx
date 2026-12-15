'use client';

import React from 'react';
import { renderMarkdown } from '@/shared/components/markdown/render-markdown';

interface ProjectBriefCardProps {
  description: string;
}

export function ProjectBriefCard({
  description,
}: ProjectBriefCardProps) {
  const safeDescription = description || '';

  return (
    <section
      aria-label="Project brief"
      className="rounded-md border border-border bg-card p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-13 font-semibold tracking-tight text-foreground">
          Project brief
        </h2>
      </div>

      {safeDescription.trim() ? (
        <div className="prose prose-sm dark:prose-invert max-w-none text-13 text-foreground leading-relaxed">
          {renderMarkdown(safeDescription)}
        </div>
      ) : (
        <p className="text-12 text-muted-foreground">
          No project description yet. Edit it in General settings.
        </p>
      )}
    </section>
  );
}
