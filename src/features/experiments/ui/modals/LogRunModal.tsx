'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Folder } from 'lucide-react';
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
import { useGroupMutationsCoordinator } from '../../core/coordinator/group.coordinator';
import { useRunMutationsCoordinator } from '../../core/coordinator/run.coordinator';
import { useExperimentsUIStore } from '../../core/store/ui.store';
import { deriveGroupCode } from '../../core/view-models/group.vm';
import type { ProtocolItem } from '../../subsystems/reproducibility/types/repro.types';
import type { SweepItem } from '../../subsystems/sweeps/types/sweep.types';
import type { ExperimentItem } from '../../types/group.types';
import type { RunStatus } from '../../types/run.types';
import {
  buildRunKeyValueMaps,
  type KeyValueRowEntry,
  KeyValueRowsField,
  parseScalarParamValue,
} from './KeyValueRowsField';

export { parseScalarParamValue };

const NONE_OPTION = '__none__';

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
  const setActiveRunId = useExperimentsUIStore((s) => s.setActiveRunId);
  const isPending = isCreating || isCreatingGroup;

  const [experimentId, setExperimentId] = useState('');
  const [newGroupName, setNewGroupName] = useState('');
  const [sweepId, setSweepId] = useState(NONE_OPTION);
  const [protocolId, setProtocolId] = useState(NONE_OPTION);
  const [name, setName] = useState('');
  const [status, setStatus] = useState<RunStatus>('completed');
  const [device, setDevice] = useState('');
  const [gitBranch, setGitBranch] = useState('');
  const [gitCommit, setGitCommit] = useState('');
  const [metrics, setMetrics] = useState<KeyValueRowEntry[]>([]);
  const [params, setParams] = useState<KeyValueRowEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    const initialGroupId = defaultGroupId || groups[0]?.id || '';
    const initialGroup = groups.find((g) => g.id === initialGroupId);
    setExperimentId(initialGroupId);
    setNewGroupName('');
    setSweepId(NONE_OPTION);
    setProtocolId(initialGroup?.protocolId ?? NONE_OPTION);
    setName('');
    setStatus('completed');
    setDevice('');
    setGitBranch('');
    setGitCommit('');
    setMetrics([]);
    setParams([]);
  }, [open, defaultGroupId, groups]);

  const groupSweeps = useMemo(
    () => sweeps.filter((sw) => sw.experimentId === experimentId),
    [sweeps, experimentId],
  );

  const isDirty = Boolean(
    name.trim() ||
      newGroupName.trim() ||
      device.trim() ||
      gitBranch.trim() ||
      gitCommit.trim() ||
      metrics.length > 0 ||
      params.length > 0,
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Run name is required.');
      return;
    }

    if (groups.length === 0 && !newGroupName.trim()) {
      setError('Group name is required.');
      return;
    }

    const parsedMaps = buildRunKeyValueMaps(metrics, params);
    if (parsedMaps.error !== null) {
      setError(parsedMaps.error);
      return;
    }

    try {
      let targetExpId = experimentId;
      if (!targetExpId) {
        const groupTitle = newGroupName.trim();
        const createdGroup = await createGroup({
          code: deriveGroupCode(groupTitle, groups),
          name: groupTitle,
        });
        targetExpId = createdGroup.id;
      }

      const createdRun = await createRun({
        experimentId: targetExpId,
        sweepId: sweepId !== NONE_OPTION ? sweepId : undefined,
        protocolId: protocolId !== NONE_OPTION ? protocolId : undefined,
        name: name.trim(),
        status,
        device: device.trim() || undefined,
        gitBranch: gitBranch.trim() || undefined,
        gitCommit: gitCommit.trim() || undefined,
        hyperparameters: parsedMaps.hyperparameters,
        summaryMetrics: parsedMaps.summaryMetrics,
      });

      setActiveRunId(createdRun.id);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to log run.');
    }
  };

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
        className="sm:max-w-[520px] max-h-[85dvh] overflow-y-auto p-6 bg-background border border-border shadow-raised-200 rounded-md"
      >
        <DialogHeader>
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
            Log Run
          </DialogTitle>
          <DialogDescription className="sr-only">
            Record an experiment run manually with optional sweep, protocol, Git, and metric fields.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-1.5">
              <Label htmlFor="log-run-name" className="text-11 font-medium text-foreground">
                Name
              </Label>
              <Input
                id="log-run-name"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter run name"
                className="h-8 text-13 bg-background border-border rounded-md placeholder:text-muted-foreground"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="log-run-status" className="text-11 font-medium text-foreground">
                Status
              </Label>
              <Select value={status} onValueChange={(v) => setStatus(v as RunStatus)}>
                <SelectTrigger
                  id="log-run-status"
                  className="w-full h-8 text-13 bg-background border-border rounded-md cursor-pointer"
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
            </div>
          </div>

          {groups.length > 0 ? (
            <div className="space-y-1.5">
              <Label htmlFor="log-run-group" className="text-11 font-medium text-foreground">
                Group
              </Label>
              <Select
                value={experimentId}
                onValueChange={(nextId) => {
                  setExperimentId(nextId);
                  setSweepId(NONE_OPTION);
                  const grp = groups.find((g) => g.id === nextId);
                  if (grp?.protocolId && protocolId === NONE_OPTION) {
                    setProtocolId(grp.protocolId);
                  }
                }}
              >
                <SelectTrigger
                  id="log-run-group"
                  className="w-full h-8 text-13 bg-background border-border rounded-md cursor-pointer"
                >
                  <SelectValue placeholder="Select group" />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  className="max-h-60 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                >
                  {groups.map((g) => (
                    <SelectItem
                      key={g.id}
                      value={g.id}
                      className="rounded-md text-13 py-1.5 px-2"
                    >
                      <div className="flex items-center gap-2">
                        <Folder className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
                        <span className="truncate text-foreground">{g.name}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="log-run-new-group" className="text-11 font-medium text-foreground">
                Group
              </Label>
              <Input
                id="log-run-new-group"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="Enter group name"
                className="h-8 text-13 bg-background border-border rounded-md placeholder:text-muted-foreground"
                required
              />
            </div>
          )}

          {(groupSweeps.length > 0 || protocols.length > 0) && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="log-run-sweep" className="text-11 font-medium text-foreground">
                  Sweep
                </Label>
                <Select
                  value={sweepId}
                  onValueChange={setSweepId}
                  disabled={groupSweeps.length === 0}
                >
                  <SelectTrigger
                    id="log-run-sweep"
                    className="w-full h-8 text-13 bg-background border-border rounded-md cursor-pointer"
                  >
                    <SelectValue placeholder="None" />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    className="max-h-60 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                  >
                    <SelectItem value={NONE_OPTION} className="text-13 rounded-md py-1.5 px-2">
                      None
                    </SelectItem>
                    {groupSweeps.map((sw) => (
                      <SelectItem key={sw.id} value={sw.id} className="text-13 rounded-md py-1.5 px-2">
                        {sw.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="log-run-protocol" className="text-11 font-medium text-foreground">
                  Protocol
                </Label>
                <Select
                  value={protocolId}
                  onValueChange={setProtocolId}
                  disabled={protocols.length === 0}
                >
                  <SelectTrigger
                    id="log-run-protocol"
                    className="w-full h-8 text-13 bg-background border-border rounded-md cursor-pointer"
                  >
                    <SelectValue placeholder="None" />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    className="max-h-60 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                  >
                    <SelectItem value={NONE_OPTION} className="text-13 rounded-md py-1.5 px-2">
                      None
                    </SelectItem>
                    {protocols.map((p) => (
                      <SelectItem key={p.id} value={p.id} className="text-13 rounded-md py-1.5 px-2">
                        {p.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="log-run-device" className="text-11 font-medium text-foreground">
                Device <span className="font-normal text-muted-foreground">(opt)</span>
              </Label>
              <Input
                id="log-run-device"
                value={device}
                onChange={(e) => setDevice(e.target.value)}
                placeholder="RTX 4090"
                className="h-8 text-12 font-mono bg-background border-border rounded-md placeholder:text-muted-foreground"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="log-run-branch" className="text-11 font-medium text-foreground">
                Git Branch <span className="font-normal text-muted-foreground">(opt)</span>
              </Label>
              <Input
                id="log-run-branch"
                value={gitBranch}
                onChange={(e) => setGitBranch(e.target.value)}
                placeholder="main"
                className="h-8 text-12 font-mono bg-background border-border rounded-md placeholder:text-muted-foreground"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="log-run-commit" className="text-11 font-medium text-foreground">
                Git Commit <span className="font-normal text-muted-foreground">(opt)</span>
              </Label>
              <Input
                id="log-run-commit"
                value={gitCommit}
                onChange={(e) => setGitCommit(e.target.value)}
                placeholder="a1b2c3d"
                className="h-8 text-12 font-mono bg-background border-border rounded-md placeholder:text-muted-foreground"
              />
            </div>
          </div>

          <KeyValueRowsField
            label="Summary Metrics"
            addLabel="Add metric"
            keyPlaceholder="Metric name"
            valuePlaceholder="0.0000"
            numericValues
            rows={metrics}
            onChange={setMetrics}
          />

          <KeyValueRowsField
            label="Hyperparameters"
            addLabel="Add parameter"
            keyPlaceholder="Parameter name"
            valuePlaceholder="Value"
            rows={params}
            onChange={setParams}
          />

          {error && (
            <p role="alert" className="text-12 text-destructive">
              {error}
            </p>
          )}

          <DialogFooter className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              disabled={isPending}
              onClick={() => onOpenChange(false)}
              className="h-8 px-3 text-13 font-medium text-foreground hover:bg-muted rounded-md cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isPending}
              className="h-8 px-3 text-13 font-medium rounded-md shadow-none cursor-pointer"
            >
              {isPending ? 'Saving...' : 'Log Run'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
