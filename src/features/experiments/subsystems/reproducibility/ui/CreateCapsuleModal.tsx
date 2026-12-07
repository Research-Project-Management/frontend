'use client';

import React, { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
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

const createCapsuleSchema = z.object({
  runId: z.string().min(1, 'Log at least one experiment run before packaging a capsule.'),
  name: z.string().trim().min(1, 'Capsule name is required.').max(255),
  baseImage: z.string(),
  dockerDigest: z.string(),
  pythonVersion: z.string(),
  cudaVersion: z.string(),
  reproCommand: z.string(),
  freezeSourceRun: z.boolean(),
});

type CreateCapsuleValues = z.infer<typeof createCapsuleSchema>;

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

  const {
    register,
    control,
    handleSubmit,
    reset,
    getValues,
    setValue,
    setError,
    formState: { errors, isDirty },
  } = useForm<CreateCapsuleValues>({
    resolver: zodResolver(createCapsuleSchema),
    defaultValues: {
      runId: '',
      name: '',
      baseImage: '',
      dockerDigest: '',
      pythonVersion: '',
      cudaVersion: '',
      reproCommand: '',
      freezeSourceRun: false,
    },
  });

  useEffect(() => {
    if (!open) return;
    const initialRun = runs.find((r) => r.id === defaultRunId) ?? runs[0];
    reset({
      runId: initialRun?.id ?? '',
      name: initialRun ? `${initialRun.name}-capsule` : '',
      baseImage: '',
      dockerDigest: '',
      pythonVersion: '',
      cudaVersion: '',
      reproCommand: '',
      freezeSourceRun: Boolean(initialRun?.isFrozen),
    });
  }, [open, defaultRunId, runs, reset]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      await createCapsule({
        runId: values.runId,
        name: values.name.trim(),
        baseImage: values.baseImage.trim() || undefined,
        dockerDigest: values.dockerDigest.trim() || undefined,
        pythonVersion: values.pythonVersion.trim() || undefined,
        cudaVersion: values.cudaVersion.trim() || undefined,
        reproCommand: values.reproCommand.trim() || undefined,
        freezeSourceRun: values.freezeSourceRun || undefined,
      });
      onOpenChange(false);
    } catch (err) {
      setError('root', {
        message: err instanceof Error ? err.message : 'Failed to package capsule.',
      });
    }
  });

  const errorMessage =
    errors.runId?.message ?? errors.name?.message ?? errors.root?.message ?? null;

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
        className="sm:max-w-[480px] max-h-[85dvh] p-0 gap-0 flex flex-col overflow-hidden bg-background border border-border shadow-raised-200 rounded-md"
      >
        <DialogHeader className="px-5 pt-4 pb-3 border-b border-border bg-background shrink-0">
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
            Package Capsule
          </DialogTitle>
          <DialogDescription className="sr-only">
            Freeze runtime image, Python, CUDA, and Git metadata for an experiment run.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="cap-run" className="text-12 font-medium text-foreground">
              Source Run
            </Label>
            <Controller
              control={control}
              name="runId"
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={(nextId) => {
                    field.onChange(nextId);
                    const picked = runs.find((r) => r.id === nextId);
                    if (picked && !getValues('name').trim()) {
                      setValue('name', `${picked.name}-capsule`);
                    }
                  }}
                  disabled={runs.length === 0}
                >
                  <SelectTrigger
                    id="cap-run"
                    size="sm"
                    className="w-full text-13 bg-background border-border rounded-md cursor-pointer"
                  >
                    <SelectValue
                      placeholder={runs.length === 0 ? 'No runs available' : 'Select run'}
                    />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    className="w-[var(--radix-select-trigger-width)] max-h-60 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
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
              )}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cap-name" className="text-12 font-medium text-foreground">
              Name
            </Label>
            <Input
              id="cap-name"
              autoFocus
              placeholder="Enter capsule name"
              className="h-8 text-13 bg-background border-border rounded-md placeholder:text-muted-foreground"
              {...register('name')}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cap-image" className="text-12 font-medium text-foreground">
              Container Image
            </Label>
            <Input
              id="cap-image"
              placeholder="Container image tag"
              className="h-8 text-12 font-mono bg-background border-border rounded-md placeholder:text-muted-foreground"
              {...register('baseImage')}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cap-digest" className="text-12 font-medium text-foreground">
              Docker Digest
            </Label>
            <Input
              id="cap-digest"
              placeholder="sha256 digest"
              className="h-8 text-12 font-mono bg-background border-border rounded-md placeholder:text-muted-foreground"
              {...register('dockerDigest')}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="cap-py" className="text-12 font-medium text-foreground">
                Python
              </Label>
              <Input
                id="cap-py"
                placeholder="3.11"
                className="h-8 text-13 font-mono bg-background border-border rounded-md placeholder:text-muted-foreground"
                {...register('pythonVersion')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cap-cuda" className="text-12 font-medium text-foreground">
                CUDA
              </Label>
              <Input
                id="cap-cuda"
                placeholder="12.1"
                className="h-8 text-13 font-mono bg-background border-border rounded-md placeholder:text-muted-foreground"
                {...register('cudaVersion')}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cap-cmd" className="text-12 font-medium text-foreground">
              Reproduction Command
            </Label>
            <Input
              id="cap-cmd"
              placeholder="python train.py --seed 42 --config configs/sota.yaml"
              className="h-8 text-12 font-mono bg-background border-border rounded-md placeholder:text-muted-foreground"
              {...register('reproCommand')}
            />
          </div>

          <Controller
            control={control}
            name="freezeSourceRun"
            render={({ field }) => (
              <label className="flex items-start gap-2.5 rounded-md border border-border bg-muted/20 px-3 py-2.5 cursor-pointer select-none">
                <Checkbox
                  id="cap-freeze-run"
                  checked={field.value}
                  onCheckedChange={(checked) => field.onChange(Boolean(checked))}
                  className="mt-0.5"
                />
                <div className="space-y-0.5 min-w-0">
                  <span className="block text-12 font-medium text-foreground">
                    Freeze source run (camera-ready immutability)
                  </span>
                  <span className="block text-11 text-muted-foreground leading-snug">
                    Locks metrics, parameters, and logs on the source run and appends a chained SHA-256 audit entry.
                  </span>
                </div>
              </label>
            )}
          />

          {errorMessage && (
            <p role="alert" className="text-12 text-destructive">
              {errorMessage}
            </p>
          )}
          </div>

          <DialogFooter className="px-5 py-3 border-t border-border bg-background shrink-0 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isCreating}
              onClick={() => onOpenChange(false)}
              className="h-8 px-3 text-13 font-medium rounded-md cursor-pointer"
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
