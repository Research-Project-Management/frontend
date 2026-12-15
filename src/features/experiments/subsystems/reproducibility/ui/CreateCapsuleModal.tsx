'use client';

import React, { useEffect, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Loader2 } from 'lucide-react';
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
import { cn } from '@/shared/lib/utils';
import { useRunPickerSearchCoordinator } from '../../../core/coordinator/run-picker.coordinator';
import type { ExperimentRunItem } from '../../../types/run.types';
import { SearchableRunPickerField } from '../../../ui/modals/SearchableRunPickerField';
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
  const [runSearch, setRunSearch] = useState('');

  const wasOpenRef = useRef(false);
  const lastAutoNameRef = useRef('');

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

  const selectedRunId = useWatch({ control, name: 'runId' });
  const {
    runs: pickerRuns,
    hasAnyRuns,
    isSearching: isSearchingRuns,
  } = useRunPickerSearchCoordinator({
    spaceId,
    query: runSearch,
    enabled: open,
    fallbackRuns: runs,
    pinnedRunId: selectedRunId || defaultRunId || null,
  });
  const selectedRun =
    pickerRuns.find((r) => r.id === selectedRunId) ??
    runs.find((r) => r.id === selectedRunId);
  const isAlreadyFrozen = Boolean(selectedRun?.isFrozen);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const initialRun =
        runs.find((r) => r.id === defaultRunId) ??
        (defaultRunId ? undefined : runs[0]);
      const autoName = initialRun ? `${initialRun.name}-capsule` : '';
      lastAutoNameRef.current = autoName;
      reset({
        runId: defaultRunId ?? initialRun?.id ?? '',
        name: autoName,
        baseImage: '',
        dockerDigest: '',
        pythonVersion: '',
        cudaVersion: '',
        reproCommand: '',
        freezeSourceRun: Boolean(initialRun?.isFrozen),
      });
    }
    wasOpenRef.current = open;
  }, [open, defaultRunId, runs, reset]);

  useEffect(() => {
    if (!open || !selectedRun || isDirty) return;
    if (!getValues('name').trim()) {
      const autoName = `${selectedRun.name}-capsule`;
      lastAutoNameRef.current = autoName;
      setValue('name', autoName);
    }
    if (selectedRun.isFrozen && !getValues('freezeSourceRun')) {
      setValue('freezeSourceRun', true);
    }
  }, [open, selectedRun, isDirty, getValues, setValue]);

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
        freezeSourceRun: isAlreadyFrozen ? undefined : values.freezeSourceRun || undefined,
      });
      onOpenChange(false);
    } catch (err) {
      setError('root', {
        message: err instanceof Error ? err.message : 'Failed to package capsule.',
      });
    }
  });

  const rootErrorMessage = errors.root?.message ?? null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isCreating) {
          if (!next) setRunSearch('');
          onOpenChange(next);
        }
      }}
    >
      <DialogContent
        onCloseAutoFocus={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => {
          if (isDirty || isCreating) e.preventDefault();
        }}
        className="sm:max-w-[480px] max-h-[85dvh] p-0 gap-0 flex flex-col overflow-hidden bg-background border border-border shadow-raised-200 rounded-md"
      >
        <DialogHeader className="px-5 pt-4 pb-2 bg-background shrink-0">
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
                <SearchableRunPickerField
                  id="cap-run"
                  runs={pickerRuns}
                  selectedRun={selectedRun}
                  searchQuery={runSearch}
                  onSearchChange={setRunSearch}
                  isSearching={isSearchingRuns}
                  disabled={!hasAnyRuns}
                  placeholder={!hasAnyRuns ? 'No runs available' : 'Select run'}
                  searchPlaceholder="Search runs..."
                  searchAriaLabel="Search source runs"
                  triggerAriaLabel="Source Run"
                  ariaInvalid={Boolean(errors.runId)}
                  ariaDescribedBy={errors.runId ? 'cap-run-error' : undefined}
                  onSelectRun={(picked) => {
                    field.onChange(picked.id);
                    const currentName = getValues('name').trim();
                    if (!currentName || currentName === lastAutoNameRef.current) {
                      const nextAutoName = `${picked.name}-capsule`;
                      lastAutoNameRef.current = nextAutoName;
                      setValue('name', nextAutoName);
                    }
                    setValue('freezeSourceRun', Boolean(picked.isFrozen));
                  }}
                />
              )}
            />
            {errors.runId && (
              <p id="cap-run-error" role="alert" className="text-12 text-destructive">
                {errors.runId.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cap-name" className="text-12 font-medium text-foreground">
              Name
            </Label>
            <Input
              id="cap-name"
              autoFocus
              placeholder="Enter capsule name"
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'cap-name-error' : undefined}
              className="h-8 text-13 bg-background border-border rounded-md placeholder:text-muted-foreground"
              {...register('name')}
            />
            {errors.name && (
              <p id="cap-name-error" role="alert" className="text-12 text-destructive">
                {errors.name.message}
              </p>
            )}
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

          <Controller
            control={control}
            name="freezeSourceRun"
            render={({ field }) => (
              <label
                htmlFor="cap-freeze-run"
                className={cn(
                  'flex items-start gap-2.5 pt-1 select-none',
                  isAlreadyFrozen ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
                )}
              >
                <Checkbox
                  id="cap-freeze-run"
                  disabled={isAlreadyFrozen}
                  checked={isAlreadyFrozen || field.value}
                  onCheckedChange={(checked) => field.onChange(Boolean(checked))}
                  className="mt-0.5"
                />
                <div className="space-y-0.5 min-w-0">
                  <span className="block text-12 font-medium text-foreground">
                    Freeze source run
                  </span>
                  <span className="block text-11 text-muted-foreground leading-snug">
                    {isAlreadyFrozen
                      ? 'This source run is already frozen.'
                      : 'Prevent further edits to this run after packaging.'}
                  </span>
                </div>
              </label>
            )}
          />

          {rootErrorMessage && (
            <p role="alert" className="text-12 text-destructive">
              {rootErrorMessage}
            </p>
          )}
          </div>

          <DialogFooter className="px-5 pt-2 pb-4 bg-background shrink-0 flex items-center justify-end gap-2">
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
              disabled={isCreating || !hasAnyRuns}
              className="h-8 px-3 text-13 font-medium rounded-md shadow-none cursor-pointer gap-1.5"
            >
              {isCreating && <Loader2 className="size-3.5 animate-spin" />}
              {isCreating ? 'Packaging...' : 'Package Capsule'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
