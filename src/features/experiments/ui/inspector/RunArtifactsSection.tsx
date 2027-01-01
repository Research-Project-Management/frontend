'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { useArtifactMutationsCoordinator } from '../../subsystems/artifacts/core/artifact.coordinator';
import type { ExperimentRunItem } from '../../types/run.types';

interface RunArtifactsSectionProps {
  spaceId: string | null;
  run: ExperimentRunItem;
  editable: boolean;
}

export function RunArtifactsSection({
  spaceId,
  run,
  editable,
}: RunArtifactsSectionProps) {
  const { unlinkFromRun } = useArtifactMutationsCoordinator(spaceId);

  const [linkErr, setLinkErr] = useState<string | null>(null);

  const links = run.artifacts ?? [];
  return (
    <div className="space-y-2 text-12">
      {linkErr && (
        <p role="alert" className="text-11 text-destructive">
          {linkErr}
        </p>
      )}

      {links.length === 0 ? (
        <p className="text-12 text-muted-foreground">No linked artifacts.</p>
      ) : (
        <div className="flex flex-col gap-0.5">
          {links.map((link) => (
            <div
              key={`${link.artifact.id}-${link.role}`}
              className="group flex items-center justify-between gap-2 -mx-1.5 rounded-md px-1.5 py-1.5 hover:bg-muted/60 transition-colors"
            >
              <div className="flex min-w-0 items-baseline gap-1.5">
                <span className="truncate text-12 text-foreground">
                  {link.artifact.name}
                </span>
                <span className="shrink-0 font-mono text-11 text-muted-foreground">
                  v{link.artifact.version.replace(/^v/, '')}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="rounded bg-muted px-1.5 py-0.5 text-10 font-medium capitalize text-muted-foreground">
                  {link.role}
                </span>
                {editable && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Unlink ${link.artifact.name}`}
                    onClick={async () => {
                      setLinkErr(null);
                      try {
                        await unlinkFromRun({
                          artifactId: link.artifact.id,
                          runId: run.id,
                          role: link.role,
                        });
                      } catch (err) {
                        setLinkErr(
                          err instanceof Error ? err.message : 'Failed to unlink artifact',
                        );
                      }
                    }}
              className="relative size-5 text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-destructive transition-opacity cursor-pointer before:absolute before:-inset-2 md:before:hidden"
                  >
                    <X className="size-3" strokeWidth={1.5} />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
