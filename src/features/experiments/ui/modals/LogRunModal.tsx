'use client';

import React, { useEffect, useMemo, useRef } from 'react';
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
import {
  useExperimentDomainSpecsCoordinator,
  useGroupMutationsCoordinator,
} from '../../core/coordinator/group.coordinator';
import { useRunMutationsCoordinator } from '../../core/coordinator/run.coordinator';
import { useExperimentsUIStore } from '../../core/store/ui.store';
import { deriveGroupCode } from '../../core/view-models/group.vm';
import type { ProtocolItem } from '../../subsystems/reproducibility/types/repro.types';
import type { SweepItem } from '../../subsystems/sweeps/types/sweep.types';
import type { ExperimentItem } from '../../types/group.types';
import {
  buildRunKeyValueMaps,
  KeyValueRowsField,
  parseScalarParamValue,
} from './KeyValueRowsField';
import { LogRunEnvFields, NONE_OPTION } from './LogRunEnvFields';
import { LogRunSourceFields } from './LogRunSourceFields';

export { parseScalarParamValue };

const keyValueEntrySchema = z.object({
  key: z.string(),
  value: z.string(),
});

const logRunSchema = z.object({
  experimentId: z.string(),
  newGroupName: z.string(),
  domain: z.enum(['ai-ml', 'systems', 'networks', 'databases', 'security', 'software-eng']).optional(),
  sweepId: z.string(),
  protocolId: z.string(),
  name: z.string().trim().min(1, 'Run name is required.').max(255),
  status: z.enum(['running', 'completed', 'failed', 'cancelled']),
  device: z.string(),
  benchmarkName: z.string(),
  sourceRepository: z.string(),
  sourceBranch: z.string(),
  metrics: z.array(keyValueEntrySchema),
  params: z.array(keyValueEntrySchema),
});

type LogRunFormValues = z.infer<typeof logRunSchema>;

interface LogRunModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaceId: string | null;
  groups: ExperimentItem[];
  sweeps?: SweepItem[];
  protocols?: ProtocolItem[];
  defaultGroupId?: string;
}

export function LogRunModal({
  open,
  onOpenChange,
  spaceId,
  groups,
  sweeps = [],
  protocols = [],
  defaultGroupId,
}: LogRunModalProps) {
  const { createRun, isCreating } = useRunMutationsCoordinator(spaceId);
  const { createGroup, isCreating: isCreatingGroup } = useGroupMutationsCoordinator(spaceId);
  const { data: domainSpecs = [] } = useExperimentDomainSpecsCoordinator(spaceId, open && groups.length === 0);
  const setActiveRunId = useExperimentsUIStore((s) => s.setActiveRunId);
  const isPending = isCreating || isCreatingGroup;

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    formState: { errors, isDirty },
  } = useForm<LogRunFormValues>({
    resolver: zodResolver(logRunSchema),
    defaultValues: {
      experimentId: '',
      newGroupName: '',
      domain: undefined,
      sweepId: NONE_OPTION,
      protocolId: NONE_OPTION,
      name: '',
      status: 'completed',
      device: '',
      benchmarkName: '',
      sourceRepository: '',
      sourceBranch: '',
      metrics: [],
      params: [],
    },
  });

  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const initialGroupId = defaultGroupId || groups[0]?.id || '';
      const initialGroup = groups.find((g) => g.id === initialGroupId);
      reset({
        experimentId: initialGroupId,
        newGroupName: '',
        domain: undefined,
        sweepId: NONE_OPTION,
        protocolId: initialGroup?.protocolId ?? NONE_OPTION,
        name: '',
        status: 'completed',
        device: '',
        benchmarkName: '',
        sourceRepository: '',
        sourceBranch: '',
        metrics: [],
        params: [],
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

  const watchedSweepId = useWatch({ control, name: 'sweepId' });
  const watchedProtocolId = useWatch({ control, name: 'protocolId' });
  const watchedDevice = useWatch({ control, name: 'device' });
  const watchedBenchmark = useWatch({ control, name: 'benchmarkName' });
  const watchedSourceRepository = useWatch({ control, name: 'sourceRepository' });
  const watchedSourceBranch = useWatch({ control, name: 'sourceBranch' });
  const watchedMetrics = useWatch({ control, name: 'metrics' });
  const watchedParams = useWatch({ control, name: 'params' });

  const groupSweeps = useMemo(
    () => sweeps.filter((sw) => sw.experimentId === watchedExpId),
    [sweeps, watchedExpId],
  );

  const onSubmit = handleSubmit(async (values) => {
    if (groups.length === 0 && !values.newGroupName.trim()) {
      setError('newGroupName', { message: 'Group name is required.' });
      return;
    }
    if (groups.length === 0 && !values.domain) {
      setError('domain', { message: 'Choose a domain.' });
      return;
    }

    const parsedMaps = buildRunKeyValueMaps(values.metrics, values.params);
    if (parsedMaps.error !== null) {
      setError('root', { message: parsedMaps.error });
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
        const createdGroup = await createGroup({
          code: deriveGroupCode(groupTitle, groups),
          name: groupTitle,
          domain: values.domain ?? 'ai-ml',
          silent: true,
        });
        targetExpId = createdGroup.id;
      }

      const createdRun = await createRun({
        experimentId: targetExpId,
        sweepId: values.sweepId !== NONE_OPTION ? values.sweepId : undefined,
        protocolId: values.protocolId !== NONE_OPTION ? values.protocolId : undefined,
        name: values.name.trim(),
        status: values.status,
        device: values.device.trim() || undefined,
        benchmarkName: values.benchmarkName.trim() || undefined,
        gitRepository: values.sourceRepository.trim() || undefined,
        gitBranch: values.sourceBranch.trim() || undefined,
        hyperparameters: parsedMaps.hyperparameters,
        summaryMetrics: parsedMaps.summaryMetrics,
      });

      setActiveRunId(createdRun.id);
      onOpenChange(false);
    } catch (err) {
      setError('root', {
        message: err instanceof Error ? err.message : 'Unable to log run.',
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
        className="sm:max-w-[520px] max-h-[85dvh] p-0 gap-0 flex flex-col overflow-hidden bg-background border border-border shadow-raised-200 rounded-md"
      >
        <DialogHeader className="px-5 pt-4 pb-2 bg-background shrink-0">
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
            Import historical run
          </DialogTitle>
          <DialogDescription className="sr-only">
            Record an experiment run with optional connected GitHub source and metric fields.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
          {groups.length > 0 ? (
            <div className="space-y-1.5">
              <Label htmlFor="log-run-group" className="text-12 font-medium text-foreground">
                Group
              </Label>
              <Controller
                control={control}
                name="experimentId"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={(nextId) => {
                      field.onChange(nextId);
                      setValue('sweepId', NONE_OPTION);
                      const grp = groups.find((g) => g.id === nextId);
                      setValue('protocolId', grp?.protocolId ?? NONE_OPTION);
                    }}
                  >
                    <SelectTrigger
                      id="log-run-group"
                      size="sm"
                      className="w-full text-13 bg-background border-border hover:border-border-hover focus-visible:border-primary focus-visible:ring-ring rounded-md cursor-pointer"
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
              <Label htmlFor="log-run-new-group" className="text-12 font-medium text-foreground">
                Group
              </Label>
              <Input
                id="log-run-new-group"
                placeholder="Enter group name"
                aria-invalid={Boolean(errors.newGroupName)}
                aria-describedby={errors.newGroupName ? 'log-run-new-group-error' : undefined}
                className="h-8 text-13 bg-background border-border rounded-md placeholder:text-muted-foreground"
                {...register('newGroupName')}
              />
              {errors.newGroupName && (
                <p id="log-run-new-group-error" role="alert" className="text-12 text-destructive">
                  {errors.newGroupName.message}
                </p>
              )}
            </div>
          )}

          {groups.length === 0 && (
            <div className="space-y-1.5">
              <Label htmlFor="log-run-new-group-domain" className="text-12 font-medium text-foreground">
                Domain
              </Label>
              <Controller
                control={control}
                name="domain"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="log-run-new-group-domain" size="sm" className="w-full text-13">
                      <SelectValue placeholder="Choose a domain" />
                    </SelectTrigger>
                    <SelectContent className="w-[var(--radix-select-trigger-width)]">
                      {domainSpecs.map((domain) => (
                        <SelectItem key={domain.id} value={domain.id} className="text-13">
                          {domain.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.domain && <p className="text-12 text-destructive">{errors.domain.message}</p>}
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-1.5 min-w-0">
              <Label htmlFor="log-run-name" className="text-12 font-medium text-foreground">
                Name
              </Label>
              <Input
                id="log-run-name"
                autoFocus
                placeholder="Enter run name"
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? 'log-run-name-error' : undefined}
                className="h-8 text-13 bg-background border-border rounded-md placeholder:text-muted-foreground"
                {...register('name')}
              />
              {errors.name && (
                <p id="log-run-name-error" role="alert" className="text-12 text-destructive">
                  {errors.name.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5 min-w-0">
              <Label htmlFor="log-run-status" className="text-12 font-medium text-foreground">
                Status
              </Label>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger
                      id="log-run-status"
                      size="sm"
                      className="w-full text-13 bg-background border-border hover:border-border-hover focus-visible:border-primary focus-visible:ring-ring rounded-md cursor-pointer"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent
                      position="popper"
                      className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                    >
                      <SelectItem value="completed" className="text-13 rounded-md py-1.5 px-2">
                        Completed
                      </SelectItem>
                      <SelectItem value="running" className="text-13 rounded-md py-1.5 px-2">
                        Running
                      </SelectItem>
                      <SelectItem value="failed" className="text-13 rounded-md py-1.5 px-2">
                        Failed
                      </SelectItem>
                      <SelectItem value="cancelled" className="text-13 rounded-md py-1.5 px-2">
                        Cancelled
                      </SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          </div>

          <LogRunEnvFields
            groupSweeps={groupSweeps}
            protocols={protocols}
            sweepId={watchedSweepId}
            onSweepChange={(v) => setValue('sweepId', v, { shouldDirty: true })}
            protocolId={watchedProtocolId}
            onProtocolChange={(v) => setValue('protocolId', v, { shouldDirty: true })}
            device={watchedDevice}
            onDeviceChange={(v) => setValue('device', v, { shouldDirty: true })}
            benchmarkName={watchedBenchmark}
            onBenchmarkNameChange={(v) => setValue('benchmarkName', v, { shouldDirty: true })}
          />

          <LogRunSourceFields
            repository={watchedSourceRepository}
            branch={watchedSourceBranch}
            onRepositoryChange={(value) => setValue('sourceRepository', value, { shouldDirty: true })}
            onBranchChange={(value) => setValue('sourceBranch', value, { shouldDirty: true })}
          />

          <KeyValueRowsField
            label="Summary Metrics"
            addLabel="Add metric"
            keyPlaceholder="Metric name"
            valuePlaceholder="0.0000"
            numericValues
            rows={watchedMetrics}
            onChange={(next) => setValue('metrics', next, { shouldDirty: true })}
          />

          <KeyValueRowsField
            label="Hyperparameters"
            addLabel="Add parameter"
            keyPlaceholder="Parameter name"
            valuePlaceholder="Value"
            rows={watchedParams}
            onChange={(next) => setValue('params', next, { shouldDirty: true })}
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
              {isPending ? 'Saving...' : 'Import run'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
