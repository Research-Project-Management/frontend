'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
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
  isAdding?: boolean;
  onAddingChange?: (adding: boolean) => void;
}

export function RunArtifactsSection({
  spaceId,
  run,
  editable,
  isAdding = false,
  onAddingChange,
}: RunArtifactsSectionProps) {
  const openModal = useExperimentsUIStore((s) => s.openModal);
  const { visibleArtifacts } = useArtifactsCoordinator(spaceId, {
    kind: null,
    stage: null,
  });
  const { linkToRun, unlinkFromRun, isLinking } =
    useArtifactMutationsCoordinator(spaceId);

  const [selectedArtId, setSelectedArtId] = useState('');
  const [role, setRole] = useState<ArtifactRole>('input');

  const links = run.artifacts ?? [];
  const effectiveArtId = selectedArtId || visibleArtifacts[0]?.id || '';

  const handleLink = async () => {
    if (!effectiveArtId) return;
    await linkToRun({ artifactId: effectiveArtId, runId: run.id, role });
    setSelectedArtId('');
    onAddingChange?.(false);
  };

  return (
    <div className="space-y-2 text-12">
      {isAdding && editable && (
        <div className="space-y-1.5 pb-1">
          {visibleArtifacts.length === 0 ? (
            <>
              <p className="text-11 text-muted-foreground leading-relaxed">
                No artifacts registered in this workspace yet.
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
                  {visibleArtifacts.map((a) => (
                    <SelectItem key={a.id} value={a.id} className="text-11 py-1 px-2">
                      {a.name} (v{a.version.replace(/^v/, '')})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="flex items-center justify-between gap-1.5">
                <Select value={role} onValueChange={(v) => setRole(v as ArtifactRole)}>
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

      {links.length === 0 ? (
        !isAdding && <p className="text-12 text-muted-foreground">No linked artifacts.</p>
      ) : (
        <div className="space-y-1">
          {links.map((link) => (
            <div
              key={`${link.artifact.id}-${link.role}`}
              className="flex items-center justify-between gap-2 rounded-sm border border-border bg-muted/25 px-2 py-1 text-11"
            >
              <div className="min-w-0 truncate">
                <span className="text-foreground">{link.artifact.name}</span>{' '}
                <span className="font-mono text-muted-foreground">
                  v{link.artifact.version.replace(/^v/, '')}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Badge variant="outline" className="text-10 capitalize">
                  {link.role}
                </Badge>
                {editable && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Unlink ${link.artifact.name}`}
                    onClick={() =>
                      void unlinkFromRun({
                        artifactId: link.artifact.id,
                        runId: run.id,
                        role: link.role,
                      })
                    }
                    className="size-5 text-muted-foreground hover:text-destructive cursor-pointer"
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
