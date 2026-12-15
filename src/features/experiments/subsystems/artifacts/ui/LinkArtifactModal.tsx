'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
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
import { useRunPickerSearchCoordinator } from '../../../core/coordinator/run-picker.coordinator';
import type { ExperimentRunItem } from '../../../types/run.types';
import { SearchableRunPickerField } from '../../../ui/modals/SearchableRunPickerField';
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
  const [runSearch, setRunSearch] = useState('');
  const [role, setRole] = useState<ArtifactRole>('input');
  const [linkErr, setLinkErr] = useState<string | null>(null);
  const [prevArtifactId, setPrevArtifactId] = useState<string | null>(artifact?.id ?? null);

  if ((artifact?.id ?? null) !== prevArtifactId) {
    setPrevArtifactId(artifact?.id ?? null);
    setSelectedRunId('');
    setRunSearch('');
    setLinkErr(null);
  }

  const targetRunId = selectedRunId || runs[0]?.id || '';
  const {
    runs: pickerRuns,
    hasAnyRuns,
    isSearching: isSearchingRuns,
  } = useRunPickerSearchCoordinator({
    spaceId,
    query: runSearch,
    enabled: Boolean(artifact),
    fallbackRuns: runs,
    pinnedRunId: targetRunId || null,
  });

  if (!artifact) return null;

  const selectedRun =
    pickerRuns.find((r) => r.id === targetRunId) ??
    runs.find((r) => r.id === targetRunId);
  const links = artifact.runLinks ?? [];

  const handleLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetRunId) return;
    setLinkErr(null);
    try {
      await linkToRun({
        artifactId: artifact.id,
        runId: targetRunId,
        role,
      });
    } catch (err) {
      setLinkErr(err instanceof Error ? err.message : 'Failed to link artifact to run');
    }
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
        className="sm:max-w-[480px] max-h-[85dvh] p-0 gap-0 flex flex-col overflow-hidden bg-background border border-border shadow-raised-200 rounded-md"
      >
        <DialogHeader className="px-5 pt-4 pb-2 bg-background shrink-0">
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
            Run Lineage
          </DialogTitle>
          <DialogDescription className="sr-only">
            Attach or detach experiment runs linked to {artifact.name}.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
          {!hasAnyRuns ? (
            <p className="text-12 text-muted-foreground">
              No active runs available in this space yet. Log a run first to attach lineage.
            </p>
          ) : (
            <form onSubmit={handleLink} className="grid grid-cols-[minmax(0,1fr)_104px_auto] items-end gap-2">
              <div className="space-y-1.5 min-w-0">
                <Label htmlFor="lineage-run" className="text-12 font-medium text-foreground">
                  Run
                </Label>
                <SearchableRunPickerField
                  id="lineage-run"
                  runs={pickerRuns}
                  selectedRun={selectedRun}
                  searchQuery={runSearch}
                  onSearchChange={setRunSearch}
                  isSearching={isSearchingRuns}
                  placeholder="Select run"
                  searchPlaceholder="Search runs..."
                  searchAriaLabel="Search runs to attach"
                  triggerAriaLabel="Run"
                  onSelectRun={(picked) => setSelectedRunId(picked.id)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="lineage-role" className="text-12 font-medium text-foreground">
                  Role
                </Label>
                <Select
                  value={role}
                  onValueChange={(v) => {
                    if (v === 'input' || v === 'output') setRole(v);
                  }}
                >
                  <SelectTrigger
                    id="lineage-role"
                    size="sm"
                    className="w-full text-13 bg-background border-border rounded-md cursor-pointer"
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
            <Label className="text-12 font-medium text-foreground">Linked Runs</Label>
            {links.length === 0 ? (
              <p className="text-12 text-muted-foreground">
                Not attached to any run yet.
              </p>
            ) : (
              <div className="space-y-1.5">
                {links.map((lk) => {
                  const matchedRun =
                    pickerRuns.find((r) => r.id === lk.runId) ??
                    runs.find((r) => r.id === lk.runId);
                  const runLabel = lk.run?.name ?? matchedRun?.name ?? 'Untitled run';
                  return (
                    <div
                      key={lk.id}
                      className="flex items-center justify-between rounded-md border border-border bg-muted/30 px-3 py-1.5 text-12"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="truncate text-foreground">{runLabel}</span>
                        <Badge variant="outline" className="text-10 capitalize shrink-0">
                          {lk.role}
                        </Badge>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        disabled={isUnlinking}
                        onClick={async () => {
                          setLinkErr(null);
                          try {
                            await unlinkFromRun({
                              artifactId: artifact.id,
                              runId: lk.runId,
                              role: lk.role,
                            });
                          } catch (err) {
                            setLinkErr(
                              err instanceof Error
                                ? err.message
                                : 'Failed to detach run link',
                            );
                          }
                        }}
                        aria-label="Detach run link"
                        className="text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        <X className="size-3.5" strokeWidth={1.5} />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
            {linkErr && (
              <p role="alert" className="text-12 text-destructive">
                {linkErr}
              </p>
            )}
          </div>
        </div>

        <DialogFooter className="px-5 pt-2 pb-4 bg-background shrink-0 flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="h-8 px-3 text-13 font-medium rounded-md cursor-pointer"
          >
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
