'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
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
      {isAdding && editable && visibleArtifacts.length > 0 && (
        <div className="space-y-1.5 rounded-md border border-border bg-muted/20 p-2">
          <div className="grid grid-cols-[1fr_88px] gap-1.5">
            <Select value={effectiveArtId} onValueChange={setSelectedArtId}>
              <SelectTrigger
                size="sm"
                className="data-[size=sm]:h-7 text-11 bg-background border-border rounded-md cursor-pointer"
              >
                <SelectValue placeholder="Artifact" />
              </SelectTrigger>
              <SelectContent
                position="popper"
                className="max-h-48 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
              >
                {visibleArtifacts.map((a) => (
                  <SelectItem key={a.id} value={a.id} className="text-11 py-1 px-2">
                    {a.name} (v{a.version.replace(/^v/, '')})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={role} onValueChange={(v) => setRole(v as ArtifactRole)}>
              <SelectTrigger
                size="sm"
                className="data-[size=sm]:h-7 text-11 bg-background border-border rounded-md cursor-pointer"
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
          </div>
          <div className="flex justify-end gap-1">
            <button
              type="button"
              onClick={() => onAddingChange?.(false)}
              className="h-6 rounded-md px-2 text-11 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!effectiveArtId || isLinking}
              onClick={() => void handleLink()}
              className="h-6 rounded-md bg-primary px-2.5 text-11 font-medium text-primary-foreground cursor-pointer transition-colors disabled:opacity-50"
            >
              Link
            </button>
          </div>
        </div>
      )}

      {links.length === 0 ? (
        <p className="text-12 text-muted-foreground">No linked artifacts.</p>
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
                <span className="text-11 capitalize text-muted-foreground">
                  {link.role}
                </span>
                {editable && (
                  <button
                    type="button"
                    aria-label={`Unlink ${link.artifact.name}`}
                    onClick={() =>
                      void unlinkFromRun({
                        artifactId: link.artifact.id,
                        runId: run.id,
                        role: link.role,
                      })
                    }
                    className="inline-flex size-5 items-center justify-center rounded-sm text-muted-foreground hover:text-destructive hover:bg-muted cursor-pointer"
                  >
                    <X className="size-3" strokeWidth={1.5} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
