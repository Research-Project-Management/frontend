'use client';

import { Clock3 } from 'lucide-react';
import type { OverviewProjectUpdate } from '../types/overview.types';

interface ProjectUpdateCardProps {
  update: OverviewProjectUpdate | null;
}

export function ProjectUpdateCard({ update }: ProjectUpdateCardProps) {
  return (
    <section
      aria-label="Latest project update"
      className="rounded-md border border-border bg-card p-4 space-y-3"
    >
      <h2 className="text-13 font-semibold tracking-tight text-foreground">
        Latest project update
      </h2>

      {update ? (
        <div className="space-y-1.5">
          <p className="text-12 text-foreground leading-relaxed">{update.message}</p>
          <p className="text-11 text-muted-foreground">
            {update.author.name} · {new Intl.DateTimeFormat('en-US', {
              dateStyle: 'medium',
            }).format(new Date(update.createdAt))}
          </p>
        </div>
      ) : (
        <p className="text-12 text-muted-foreground">
          No project update has been posted yet.
        </p>
      )}
    </section>
  );
}
