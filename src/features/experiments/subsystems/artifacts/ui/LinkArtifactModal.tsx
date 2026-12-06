'use client';

import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { Label } from '@/shared/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import type { ExperimentRunItem } from '../../../types/run.types';
import { useArtifactMutationsCoordinator } from '../core/artifact.coordinator';
import type { ArtifactItem, ArtifactRole } from '../types/artifact.types';

interface LinkArtifactModalProps {
  artifact: ArtifactItem | null;
  onClose: () => void;
  spaceId: string | null;
  runs: ExperimentRunItem[];
}

export function LinkArtifactModal({
  artifact,
  onClose,
  spaceId,
  runs,
}: LinkArtifactModalProps) {
  const { linkToRun, isLinking, unlinkFromRun, isUnlinking } =
    useArtifactMutationsCoordinator(spaceId);

  const [selectedRunId, setSelectedRunId] = useState('');
  const [role, setRole] = useState<ArtifactRole>('input');

  if (!artifact) return null;

  const targetRunId = selectedRunId || runs[0]?.id || '';
  const links = artifact.runLinks ?? [];

  const handleLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetRunId) return;
    await linkToRun({
      artifactId: artifact.id,
      runId: targetRunId,
      role,
    });
  };

  return (
    <Dialog
      open={Boolean(artifact)}
      onOpenChange={(open) => {
        if (!open && !isLinking && !isUnlinking) onClose();
      }}
    >
      <DialogContent
        onCloseAutoFocus={(e) => e.preventDefault()}
        className="sm:max-w-[480px] p-6 bg-background border border-border shadow-raised-200 rounded-md"
      >
        <DialogHeader className="space-y-0.5">
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
            Run Lineage
          </DialogTitle>
          <DialogDescription className="text-12 text-muted-foreground truncate">
            {artifact.name} · v{artifact.version.replace(/^v/, '')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {runs.length === 0 ? (
            <p className="text-12 text-muted-foreground">
              No active runs available in this space yet. Log a run first to attach lineage.
            </p>
          ) : (
            <form onSubmit={handleLink} className="grid grid-cols-[1fr_112px_auto] items-end gap-2">
              <div className="space-y-1.5 min-w-0">
                <Label htmlFor="lineage-run" className="text-11 font-medium text-foreground">
                  Run
                </Label>
                <Select value={targetRunId} onValueChange={setSelectedRunId}>
                  <SelectTrigger
                    id="lineage-run"
                    className="w-full h-8 text-13 bg-background border-border rounded-md cursor-pointer"
                  >
                    <SelectValue placeholder="Select run" />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    className="max-h-60 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                  >
                    {runs.map((r) => (
                      <SelectItem
                        key={r.id}
                        value={r.id}
                        className="text-13 rounded-md py-1.5 px-2"
                      >
                        {r.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="lineage-role" className="text-11 font-medium text-foreground">
                  Role
                </Label>
                <Select value={role} onValueChange={(v) => setRole(v as ArtifactRole)}>
                  <SelectTrigger
                    id="lineage-role"
                    className="w-full h-8 text-13 bg-background border-border rounded-md cursor-pointer"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                  >
                    <SelectItem value="input" className="text-13 rounded-md py-1.5 px-2">
                      Input
                    </SelectItem>
                    <SelectItem value="output" className="text-13 rounded-md py-1.5 px-2">
                      Output
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <Button
                type="submit"
                disabled={isLinking || !targetRunId}
                className="h-8 px-3 text-13 font-medium rounded-md shadow-none cursor-pointer"
              >
                {isLinking ? 'Linking...' : 'Attach'}
              </Button>
            </form>
          )}

          <div className="space-y-1.5">
            <span className="text-11 font-medium text-muted-foreground">Linked Runs</span>
            {links.length === 0 ? (
              <p className="text-12 text-muted-foreground">
                Not attached to any run yet.
              </p>
            ) : (
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {links.map((lk) => {
                  const matchedRun = runs.find((r) => r.id === lk.runId);
                  const runLabel = lk.run?.name ?? matchedRun?.name ?? 'Untitled run';
                  return (
                    <div
                      key={lk.id}
                      className="flex items-center justify-between rounded-md bg-muted/40 px-3 py-1.5 text-12"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="rounded bg-background px-1.5 py-0.5 font-mono text-10 uppercase text-muted-foreground border border-border">
                          {lk.role}
                        </span>
                        <span className="truncate text-foreground">{runLabel}</span>
                      </div>
                      <button
                        type="button"
                        disabled={isUnlinking}
                        onClick={() =>
                          void unlinkFromRun({
                            artifactId: artifact.id,
                            runId: lk.runId,
                            role: lk.role,
                          })
                        }
                        aria-label="Detach run link"
                        className="size-6 flex items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-muted cursor-pointer"
                      >
                        <Trash2 className="size-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <DialogFooter className="flex justify-end pt-1">
            <Button
              type="button"
              variant="ghost"
              onClick={onClose}
              className="h-8 px-3 text-13 font-medium text-foreground hover:bg-muted rounded-md cursor-pointer"
            >
              Done
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
