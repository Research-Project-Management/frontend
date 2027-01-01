'use client';

import React, { useEffect, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Folder, Loader2 } from 'lucide-react';
import { z } from 'zod';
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
import { useGroupMutationsCoordinator } from '../../../core/coordinator/group.coordinator';
import { deriveGroupCode } from '../../../core/view-models/group.vm';
import type { ExperimentItem } from '../../../types/group.types';
import { useSweepMutationsCoordinator } from '../core/sweep.coordinator';
import type {
  SearchParameterSpec,
  SecondaryObjectiveSpec,
} from '../types/sweep.types';
import { SweepSearchSpaceSection } from './SweepSearchSpaceSection';

const createSweepSchema = z.object({
  experimentId: z.string(),
  newGroupName: z.string(),
  name: z.string().trim().min(1, 'Sweep name is required.').max(255),
  method: z.enum(['bayesian', 'grid', 'random', 'manual']),
  objectiveKey: z.string().trim().min(1, 'Objective metric is required.').max(128),
  objectiveDirection: z.enum(['maximize', 'minimize']),
  maxTrials: z.string(),
  enableAsha: z.boolean(),
});

type CreateSweepFormValues = z.infer<typeof createSweepSchema>;

interface CreateSweepModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaceId: string | null;
  groups: ExperimentItem[];
  defaultGroupId?: string;
}

export function CreateSweepModal({
  open,
  onOpenChange,
  spaceId,
  groups,
  defaultGroupId,
}: CreateSweepModalProps) {
  const { createSweep, isCreating } = useSweepMutationsCoordinator(spaceId);
  const { createGroup, isCreating: isCreatingGroup } = useGroupMutationsCoordinator(spaceId);
  const isPending = isCreating || isCreatingGroup;

  const [searchSpace, setSearchSpace] = useState<Record<string, SearchParameterSpec>>({});
  const [secondaryObjectives, setSecondaryObjectives] = useState<SecondaryObjectiveSpec[]>([]);
  const [prevOpen, setPrevOpen] = useState(open);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (!open) {
      setSearchSpace({});
      setSecondaryObjectives([]);
    }
  }

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    formState: { errors, isDirty },
  } = useForm<CreateSweepFormValues>({
    resolver: zodResolver(createSweepSchema),
    defaultValues: {
      experimentId: '',
      newGroupName: '',
      name: '',
      method: 'bayesian',
      objectiveKey: '',
      objectiveDirection: 'maximize',
      maxTrials: '24',
      enableAsha: true,
    },
  });

  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      reset({
        experimentId: defaultGroupId || groups[0]?.id || '',
        newGroupName: '',
        name: '',
        method: 'bayesian',
        objectiveKey: '',
        objectiveDirection: 'maximize',
        maxTrials: '24',
        enableAsha: true,
      });
    }
    wasOpenRef.current = open;
  }, [open, defaultGroupId, groups, reset]);

  const watchedExpId = useWatch({ control, name: 'experimentId' });
  const watchedNewGroupName = useWatch({ control, name: 'newGroupName' });
  useEffect(() => {
    if (open && !watchedExpId && !watchedNewGroupName.trim() && groups.length > 0) {
      setValue('experimentId', defaultGroupId || groups[0].id);
    }
  }, [open, watchedExpId, watchedNewGroupName, groups, defaultGroupId, setValue]);

  const watchedMethod = useWatch({ control, name: 'method' });
  const watchedMaxTrials = useWatch({ control, name: 'maxTrials' });
  const watchedEnableAsha = useWatch({ control, name: 'enableAsha' });

  const onSubmit = handleSubmit(async (values) => {
    if (groups.length === 0 && !values.newGroupName.trim()) {
      setError('newGroupName', { message: 'Group name is required.' });
      return;
    }

    try {
      let targetExpId = values.experimentId;
      if (!targetExpId) {
        const groupTitle = values.newGroupName.trim();
        if (!groupTitle) {
          setError('newGroupName', { message: 'Group name is required.' });
          return;
        }
        const grp = await createGroup({
          code: deriveGroupCode(groupTitle, groups),
          name: groupTitle,
          domain: 'ai-ml',
          silent: true,
        });
        targetExpId = grp.id;
      }

      const parsedMax = Number(values.maxTrials);
      await createSweep({
        experimentId: targetExpId,
        name: values.name.trim(),
        method: values.method,
        objectiveKey: values.objectiveKey.trim(),
        objectiveDirection: values.objectiveDirection,
        ...(Number.isFinite(parsedMax) && parsedMax >= 1
          ? { maxTrials: Math.round(parsedMax) }
          : {}),
        ...(Object.keys(searchSpace).length > 0 ? { searchSpace } : {}),
        ...(secondaryObjectives.length > 0 ? { secondaryObjectives } : {}),
        prunerConfig: {
          enabled: values.enableAsha,
          minResource: 5,
          reductionFactor: 3,
        },
      });
      onOpenChange(false);
    } catch (err) {
      setError('root', {
        message: err instanceof Error ? err.message : 'Failed to create sweep.',
      });
    }
  });

  const rootErrorMessage = errors.root?.message ?? null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isPending) onOpenChange(next);
      }}
    >
      <DialogContent
        onCloseAutoFocus={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => {
          if (isDirty || isPending) e.preventDefault();
        }}
        className="sm:max-w-[500px] max-h-[85dvh] p-0 gap-0 flex flex-col overflow-hidden bg-background border border-border shadow-raised-200 rounded-md"
      >
        <DialogHeader className="px-5 pt-4 pb-2 bg-background shrink-0">
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
            New Sweep
          </DialogTitle>
          <DialogDescription className="sr-only">
            Configure search method, multi-objective metrics, and search space for an HPO sweep.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="sweep-name" className="text-12 font-medium text-foreground">
              Name
            </Label>
            <Input
              id="sweep-name"
              autoFocus
              placeholder="Enter sweep name"
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'sweep-name-error' : undefined}
              className="h-8 text-13 bg-background border-border rounded-md placeholder:text-muted-foreground"
              {...register('name')}
            />
            {errors.name && (
              <p id="sweep-name-error" role="alert" className="text-12 text-destructive">
                {errors.name.message}
              </p>
            )}
          </div>

          {groups.length > 0 ? (
            <div className="space-y-1.5">
              <Label htmlFor="sweep-group" className="text-12 font-medium text-foreground">
                Group
              </Label>
              <Controller
                control={control}
                name="experimentId"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger
                      id="sweep-group"
                      size="sm"
                      className="w-full text-13 bg-background border-border rounded-md cursor-pointer"
                    >
                      <SelectValue placeholder="Select group" />
                    </SelectTrigger>
                    <SelectContent
                      position="popper"
                      className="w-[var(--radix-select-trigger-width)] max-h-60 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                    >
                      {groups.map((g) => (
                        <SelectItem
                          key={g.id}
                          value={g.id}
                          className="rounded-md text-13 py-1.5 px-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Folder className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
                            <span className="truncate text-foreground">{g.name}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="sweep-new-group" className="text-12 font-medium text-foreground">
                Group
              </Label>
              <Input
                id="sweep-new-group"
                placeholder="Enter group name"
                aria-invalid={Boolean(errors.newGroupName)}
                aria-describedby={errors.newGroupName ? 'sweep-new-group-error' : undefined}
                className="h-8 text-13 bg-background border-border rounded-md placeholder:text-muted-foreground"
                {...register('newGroupName')}
              />
              {errors.newGroupName && (
                <p id="sweep-new-group-error" role="alert" className="text-12 text-destructive">
                  {errors.newGroupName.message}
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5 min-w-0">
              <Label htmlFor="sweep-method" className="text-12 font-medium text-foreground">
                Method
              </Label>
              <Controller
                control={control}
                name="method"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger
                      id="sweep-method"
                      size="sm"
                      className="w-full text-13 bg-background border-border rounded-md cursor-pointer"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent
                      position="popper"
                      className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                    >
                      <SelectItem value="bayesian" className="text-13 rounded-md py-1.5 px-2">
                        Bayesian (TPE)
                      </SelectItem>
                      <SelectItem value="grid" className="text-13 rounded-md py-1.5 px-2">
                        Grid
                      </SelectItem>
                      <SelectItem value="random" className="text-13 rounded-md py-1.5 px-2">
                        Random (Halton)
                      </SelectItem>
                      <SelectItem value="manual" className="text-13 rounded-md py-1.5 px-2">
                        Manual
                      </SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            <div className="space-y-1.5 min-w-0">
              <Label htmlFor="sweep-obj-key" className="text-12 font-medium text-foreground">
                Primary Objective
              </Label>
              <Input
                id="sweep-obj-key"
                placeholder="f1"
                aria-invalid={Boolean(errors.objectiveKey)}
                aria-describedby={errors.objectiveKey ? 'sweep-obj-key-error' : undefined}
                className="h-8 text-13 font-mono bg-background border-border rounded-md placeholder:text-muted-foreground"
                {...register('objectiveKey')}
              />
              {errors.objectiveKey && (
                <p id="sweep-obj-key-error" role="alert" className="text-12 text-destructive">
                  {errors.objectiveKey.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5 min-w-0">
              <Label htmlFor="sweep-obj-dir" className="text-12 font-medium text-foreground">
                Direction
              </Label>
              <Controller
                control={control}
                name="objectiveDirection"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger
                      id="sweep-obj-dir"
                      size="sm"
                      className="w-full text-13 bg-background border-border rounded-md cursor-pointer"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent
                      position="popper"
                      className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                    >
                      <SelectItem value="maximize" className="text-13 rounded-md py-1.5 px-2">
                        Maximize
                      </SelectItem>
                      <SelectItem value="minimize" className="text-13 rounded-md py-1.5 px-2">
                        Minimize
                      </SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          </div>

          {watchedMethod !== 'manual' && (
            <SweepSearchSpaceSection
              searchSpace={searchSpace}
              onSearchSpaceChange={setSearchSpace}
              secondaryObjectives={secondaryObjectives}
              onSecondaryObjectivesChange={setSecondaryObjectives}
              enableAsha={watchedEnableAsha}
              onEnableAshaChange={(v) => setValue('enableAsha', v, { shouldDirty: true })}
              maxTrials={watchedMaxTrials}
              onMaxTrialsChange={(v) => setValue('maxTrials', v, { shouldDirty: true })}
            />
          )}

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
              disabled={isPending}
              onClick={() => onOpenChange(false)}
              className="h-8 px-3 text-13 font-medium rounded-md cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isPending}
              className="h-8 px-3 text-13 font-medium rounded-md shadow-none cursor-pointer gap-1.5"
            >
              {isPending && <Loader2 className="size-3.5 animate-spin" />}
              {isPending ? 'Creating...' : 'Create Sweep'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
