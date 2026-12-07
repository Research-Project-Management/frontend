'use client';

import React, { useEffect, useState } from 'react';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import type { ExperimentRunItem } from '../../../types/run.types';
import { useCapsulesCoordinator } from '../core/repro.coordinator';

interface CreateCapsuleModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaceId: string | null;
  runs: ExperimentRunItem[];
  defaultRunId?: string;
}

export function CreateCapsuleModal({
  open,
  onOpenChange,
  spaceId,
  runs,
  defaultRunId,
}: CreateCapsuleModalProps) {
  const { createCapsule, isCreating } = useCapsulesCoordinator(spaceId);

  const [runId, setRunId] = useState('');
  const [name, setName] = useState('');
  const [baseImage, setBaseImage] = useState('');
  const [dockerDigest, setDockerDigest] = useState('');
  const [pythonVersion, setPythonVersion] = useState('');
  const [cudaVersion, setCudaVersion] = useState('');
  const [reproCommand, setReproCommand] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    const initialRun = runs.find((r) => r.id === defaultRunId) ?? runs[0];
    setRunId(initialRun?.id ?? '');
    setName(initialRun ? `${initialRun.name}-capsule` : '');
    setBaseImage('');
    setDockerDigest('');
    setPythonVersion('');
    setCudaVersion('');
    setReproCommand('');
  }, [open, defaultRunId, runs]);

  const isDirty = Boolean(
    baseImage.trim() || dockerDigest.trim() || pythonVersion.trim() || cudaVersion.trim(),
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!runId) {
      setError('Log at least one experiment run before packaging a capsule.');
      return;
    }
    if (!name.trim()) {
      setError('Capsule name is required.');
      return;
    }

    try {
      await createCapsule({
        runId,
        name: name.trim(),
        baseImage: baseImage.trim() || undefined,
        dockerDigest: dockerDigest.trim() || undefined,
        pythonVersion: pythonVersion.trim() || undefined,
        cudaVersion: cudaVersion.trim() || undefined,
        reproCommand: reproCommand.trim() || undefined,
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to package capsule.');
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isCreating) onOpenChange(next);
      }}
    >
      <DialogContent
        onCloseAutoFocus={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => {
          if (isDirty || isCreating) e.preventDefault();
        }}
        className="sm:max-w-[480px] p-6 bg-background border border-border shadow-raised-200 rounded-md"
      >
        <DialogHeader>
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
            Package Capsule
          </DialogTitle>
          <DialogDescription className="sr-only">
            Freeze runtime image, Python, CUDA, and Git metadata for an experiment run.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="cap-run" className="text-11 font-medium text-foreground">
              Source Run
            </Label>
            <Select
              value={runId}
              onValueChange={(nextId) => {
                setRunId(nextId);
                const picked = runs.find((r) => r.id === nextId);
                if (picked && !name.trim()) {
                  setName(`${picked.name}-capsule`);
                }
              }}
              disabled={runs.length === 0}
            >
              <SelectTrigger
                id="cap-run"
                size="sm"
                className="w-full text-13 bg-background border-border rounded-md cursor-pointer"
              >
                <SelectValue placeholder={runs.length === 0 ? 'No runs available' : 'Select run'} />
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
            <Label htmlFor="cap-name" className="text-11 font-medium text-foreground">
              Name
            </Label>
            <Input
              id="cap-name"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter capsule name"
              className="h-8 text-13 bg-background border-border rounded-md placeholder:text-muted-foreground"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cap-image" className="text-11 font-medium text-foreground">
              Container Image
            </Label>
            <Input
              id="cap-image"
              value={baseImage}
              onChange={(e) => setBaseImage(e.target.value)}
              placeholder="Container image tag"
              className="h-8 text-12 font-mono bg-background border-border rounded-md placeholder:text-muted-foreground"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cap-digest" className="text-11 font-medium text-foreground">
              Docker Digest
            </Label>
            <Input
              id="cap-digest"
              value={dockerDigest}
              onChange={(e) => setDockerDigest(e.target.value)}
              placeholder="sha256 digest"
              className="h-8 text-12 font-mono bg-background border-border rounded-md placeholder:text-muted-foreground"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="cap-py" className="text-11 font-medium text-foreground">
                Python
              </Label>
              <Input
                id="cap-py"
                value={pythonVersion}
                onChange={(e) => setPythonVersion(e.target.value)}
                placeholder="3.11"
                className="h-8 text-13 font-mono bg-background border-border rounded-md placeholder:text-muted-foreground"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cap-cuda" className="text-11 font-medium text-foreground">
                CUDA
              </Label>
              <Input
                id="cap-cuda"
                value={cudaVersion}
                onChange={(e) => setCudaVersion(e.target.value)}
                placeholder="12.1"
                className="h-8 text-13 font-mono bg-background border-border rounded-md placeholder:text-muted-foreground"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cap-cmd" className="text-11 font-medium text-foreground">
              Reproduction Command
            </Label>
            <Input
              id="cap-cmd"
              value={reproCommand}
              onChange={(e) => setReproCommand(e.target.value)}
              placeholder="python train.py --seed 42 --config configs/sota.yaml"
              className="h-8 text-12 font-mono bg-background border-border rounded-md placeholder:text-muted-foreground"
            />
          </div>

          {error && (
            <p role="alert" className="text-12 text-destructive">
              {error}
            </p>
          )}

          <DialogFooter className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              disabled={isCreating}
              onClick={() => onOpenChange(false)}
              className="h-8 px-3 text-13 font-medium text-foreground hover:bg-muted rounded-md cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isCreating || runs.length === 0}
              className="h-8 px-3 text-13 font-medium rounded-md shadow-none cursor-pointer"
            >
              {isCreating ? 'Packaging...' : 'Package Capsule'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
