'use client';

import { useState } from 'react';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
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

interface RunArtifactModalProps {
  spaceId: string | null;
  runId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function RunArtifactModal({ spaceId, runId, open, onOpenChange }: RunArtifactModalProps) {
  const openModal = useExperimentsUIStore((state) => state.openModal);
  const { allArtifacts, isLoading } = useArtifactsCoordinator(
    spaceId,
    { kind: null, stage: null },
    { enabled: open, fetchRuns: false },
  );
  const { linkToRun, isLinking } = useArtifactMutationsCoordinator(spaceId);
  const [artifactId, setArtifactId] = useState('');
  const [role, setRole] = useState<ArtifactRole>('input');
  const [error, setError] = useState<string | null>(null);

  const selectedArtifactId = artifactId || allArtifacts[0]?.id || '';

  const submit = async () => {
    if (!selectedArtifactId) {
      setError('Select an artifact first.');
      return;
    }
    setError(null);
    try {
      await linkToRun({ artifactId: selectedArtifactId, runId, role });
      setArtifactId('');
      setRole('input');
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to link artifact.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-md gap-4 rounded-md border border-border bg-background p-5 shadow-raised-200">
        <DialogHeader className="text-left">
          <DialogTitle className="text-14 font-semibold tracking-tight">Link artifact</DialogTitle>
        </DialogHeader>

        {isLoading ? (
          <p className="text-12 text-muted-foreground">Loading artifacts...</p>
        ) : allArtifacts.length === 0 ? (
          <div className="space-y-3">
            <p className="text-12 text-muted-foreground">No artifacts are registered in this workspace.</p>
            <Button type="button" variant="outline" onClick={() => {
              onOpenChange(false);
              openModal('create-artifact');
            }}>
              Register artifact
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="run-artifact" className="text-12 font-medium text-foreground">Artifact</label>
              <Select value={selectedArtifactId} onValueChange={setArtifactId}>
                <SelectTrigger id="run-artifact" size="sm" className="w-full text-12">
                  <SelectValue placeholder="Select artifact" />
                </SelectTrigger>
                <SelectContent className="w-[var(--radix-select-trigger-width)]">
                  {allArtifacts.map((artifact) => (
                    <SelectItem key={artifact.id} value={artifact.id}>
                      {artifact.name} (v{artifact.version.replace(/^v/, '')})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="run-artifact-role" className="text-12 font-medium text-foreground">Role</label>
              <Select value={role} onValueChange={(value) => {
                if (value === 'input' || value === 'output') setRole(value);
              }}>
                <SelectTrigger id="run-artifact-role" size="sm" className="w-full text-12">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="input">Input</SelectItem>
                  <SelectItem value="output">Output</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {error && <p className="text-12 text-destructive" role="alert">{error}</p>}
          </div>
        )}

        <DialogFooter className="flex-row justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          {allArtifacts.length > 0 && (
            <Button type="button" disabled={isLinking || isLoading} onClick={() => void submit()}>
              {isLinking ? 'Linking...' : 'Link artifact'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
