'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { useExperimentsUIStore } from '../../core/store/ui.store';
import {
  useArtifactMutationsCoordinator,
  useArtifactsCoordinator,
} from '../../subsystems/artifacts/core/artifact.coordinator';
import type { ArtifactRole } from '../../subsystems/artifacts/types/artifact.types';
import type { ExperimentRunItem } from '../../types/run.types';

interface RunArtifactsSectionProps {
  spaceId: string | null;
  run: ExperimentRunItem;
  editable: boolean;
  enabled?: boolean;
  isAdding?: boolean;
  onAddingChange?: (adding: boolean) => void;
}

export function RunArtifactsSection({
  spaceId,
  run,
  editable,
  enabled = true,
  isAdding = false,
  onAddingChange,
}: RunArtifactsSectionProps) {
  const openModal = useExperimentsUIStore((s) => s.openModal);
  const { allArtifacts } = useArtifactsCoordinator(
    spaceId,
    { kind: null, stage: null },
    { enabled, fetchRuns: false },
  );
  const { linkToRun, unlinkFromRun, isLinking } =
    useArtifactMutationsCoordinator(spaceId);

  const [selectedArtId, setSelectedArtId] = useState('');
  const [role, setRole] = useState<ArtifactRole>('input');

  const [linkErr, setLinkErr] = useState<string | null>(null);

  const links = run.artifacts ?? [];
  const effectiveArtId = selectedArtId || allArtifacts[0]?.id || '';

  const handleLink = async () => {
    if (!effectiveArtId) return;
    setLinkErr(null);
    try {
      await linkToRun({ artifactId: effectiveArtId, runId: run.id, role });
      setSelectedArtId('');
      onAddingChange?.(false);
    } catch (err) {
      setLinkErr(err instanceof Error ? err.message : 'Failed to link artifact');
    }
  };

  return (
    <div className="space-y-2 text-12">
      {isAdding && editable && (
        <div className="space-y-1.5 pb-1">
          {allArtifacts.length === 0 ? (
            <>
              <p className="text-11 text-muted-foreground leading-relaxed">
                No artifacts registered in this space yet.
              </p>
              <div className="flex items-center justify-end gap-1.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => onAddingChange?.(false)}
                  className="text-11 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="xs"
                  onClick={() => {
                    onAddingChange?.(false);
                    openModal('create-artifact');
                  }}
                  className="text-11 cursor-pointer"
                >
                  Register artifact
                </Button>
              </div>
            </>
          ) : (
            <>
              <Select value={effectiveArtId} onValueChange={setSelectedArtId}>
                <SelectTrigger
                  size="sm"
                  aria-label="Select artifact"
                  className="w-full min-w-0 data-[size=sm]:h-7 px-2 text-11 bg-background border-border rounded-md cursor-pointer"
                >
                  <SelectValue placeholder="Artifact" />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  className="w-[var(--radix-select-trigger-width)] max-w-[min(22rem,calc(100vw-2rem))] max-h-48 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                >
                  {allArtifacts.map((a) => (
                    <SelectItem key={a.id} value={a.id} className="text-11 py-1 px-2">
                      {a.name} (v{a.version.replace(/^v/, '')})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="flex items-center justify-between gap-1.5">
                <Select
                  value={role}
                  onValueChange={(v) => {
                    if (v === 'input' || v === 'output') setRole(v);
                  }}
                >
                  <SelectTrigger
                    size="sm"
                    aria-label="Artifact role"
                    className="w-24 shrink-0 data-[size=sm]:h-7 px-2 text-11 bg-background border-border rounded-md cursor-pointer"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                  >
                    <SelectItem value="input" className="text-11 py-1 px-2">
                      Input
                    </SelectItem>
                    <SelectItem value="output" className="text-11 py-1 px-2">
                      Output
                    </SelectItem>
                  </SelectContent>
                </Select>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => onAddingChange?.(false)}
                    className="text-11 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    disabled={!effectiveArtId || isLinking}
                    onClick={() => void handleLink()}
                    className="text-11 shadow-none cursor-pointer"
                  >
                    Link
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {linkErr && (
        <p role="alert" className="text-11 text-destructive">
          {linkErr}
        </p>
      )}

      {links.length === 0 ? (
        !isAdding && <p className="text-12 text-muted-foreground">No linked artifacts.</p>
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
