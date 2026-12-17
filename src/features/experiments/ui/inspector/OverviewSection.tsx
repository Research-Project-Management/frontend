'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Button } from '@/shared/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { cn } from '@/shared/lib/utils';
import { formatDuration, formatShortDate } from '../../core/view-models/run.vm';
import type { ProtocolItem } from '../../subsystems/reproducibility/types/repro.types';
import type { SweepItem } from '../../subsystems/sweeps/types/sweep.types';
import type { ExperimentRunItem, RunStatus, UpdateRunPayload } from '../../types/run.types';
import { RunStatusGlyph } from '../runs/RunStatusGlyph';
import { OverviewGitAndBenchmarkFields } from './OverviewGitAndBenchmarkFields';
import { WorkItemLinksBlock } from './WorkItemLinksBlock';
import { Input } from '@/shared/components/ui/input';

const NONE_VALUE = '__none__';

type BenchmarkRole = 'none' | 'baseline' | 'sota';

function toRunStatus(val: string): RunStatus | null {
  return val === 'running' || val === 'completed' || val === 'failed' || val === 'cancelled'
    ? val
    : null;
}

function toBenchmarkRole(val: string): BenchmarkRole | null {
  return val === 'none' || val === 'baseline' || val === 'sota' ? val : null;
}

interface OverviewSectionProps {
  spaceId?: string | null;
  isProject?: boolean;
  hideGroup?: boolean;
  run: ExperimentRunItem;
  sweeps?: SweepItem[];
  protocols?: ProtocolItem[];
  canEdit: boolean;
  onPatchRun: (patch: UpdateRunPayload) => void;
}

export function OverviewSection({
  spaceId = null,
  isProject = false,
  hideGroup = false,
  run,
  sweeps = [],
  protocols = [],
  canEdit,
  onPatchRun,
}: OverviewSectionProps) {
  const isTrash = Boolean(run.deletedAt);
  const editable = canEdit && !isTrash && !run.isFrozen;

  const serverDevice = run.device ?? '';
  const [deviceDraft, setDeviceDraft] = useState(serverDevice);
  const [prevDevice, setPrevDevice] = useState(serverDevice);
  const [isDeviceFocused, setIsDeviceFocused] = useState(false);
  const skipDeviceBlurRef = useRef(false);

  if (serverDevice !== prevDevice) {
    setPrevDevice(serverDevice);
    if (!isDeviceFocused) {
      setDeviceDraft(serverDevice);
    }
  }

  const groupSweeps = useMemo(
    () => sweeps.filter((sw) => sw.experimentId === run.experimentId),
    [sweeps, run.experimentId],
  );

  const benchmarkRole: BenchmarkRole = run.isSota
    ? 'sota'
    : run.isBaseline
      ? 'baseline'
      : 'none';

  const commitDevice = () => {
    if (!editable) return;
    const next = deviceDraft.trim() || null;
    if (next !== (run.device ?? null)) {
      onPatchRun({ device: next });
    }
  };

  const labelClass =
    'text-12 font-normal text-muted-foreground text-left pl-1.5 select-none whitespace-nowrap truncate';
  const triggerClass =
    'w-full min-w-0 overflow-hidden px-2 text-12 border-transparent bg-transparent hover:bg-muted focus:border-primary shadow-none rounded-md cursor-pointer justify-between data-[size=sm]:h-7 [&>svg]:opacity-0 hover:[&>svg]:opacity-100 focus-visible:[&>svg]:opacity-100 data-[state=open]:[&>svg]:opacity-100 [&>svg]:transition-opacity';

  return (
    <div className="space-y-2.5 text-12">
      <dl className="space-y-0.5">
        <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-2 py-0.5">
          <dt className={labelClass}>Status</dt>
          <dd className="flex items-center gap-1.5 min-w-0">
            {editable ? (
              <Select
                value={run.status}
                onValueChange={(next) => {
                  const status = toRunStatus(next);
                  if (status && status !== run.status) onPatchRun({ status });
                }}
              >
                <SelectTrigger
                  size="sm"
                  aria-label="Run status"
                  className={cn(triggerClass, run.isStalled && 'flex-1 w-auto')}
                >
                  <SelectValue>
                    <RunStatusGlyph status={run.status} />
                  </SelectValue>
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                >
                  <SelectItem value="completed" className="text-12 rounded-md py-1.5 px-2">
                    <RunStatusGlyph status="completed" />
                  </SelectItem>
                  <SelectItem
                    value="running"
                    disabled={run.status !== 'running'}
                    className="text-12 rounded-md py-1.5 px-2"
                  >
                    <RunStatusGlyph status="running" />
                  </SelectItem>
                  <SelectItem value="failed" className="text-12 rounded-md py-1.5 px-2">
                    <RunStatusGlyph status="failed" />
                  </SelectItem>
                  <SelectItem value="cancelled" className="text-12 rounded-md py-1.5 px-2">
                    <RunStatusGlyph status="cancelled" />
                  </SelectItem>
                </SelectContent>
              </Select>
            ) : (
              <div className="px-2 h-7 flex items-center">
                <RunStatusGlyph status={run.status} />
              </div>
            )}
            {run.isStalled && (
              <span className="inline-flex items-center gap-1 shrink-0 text-11 text-warning">
                <span>Stalled</span>
                {editable && (
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => onPatchRun({ status: 'failed' })}
                    className="h-5 border-destructive/40 bg-destructive/10 px-1.5 text-10 text-destructive hover:bg-destructive/15 cursor-pointer"
                  >
                    Mark failed
                  </Button>
                )}
              </span>
            )}
          </dd>
        </div>

        <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-2 py-0.5">
          <dt className={labelClass}>Role</dt>
          <dd className="min-w-0">
            {editable ? (
              <Select
                value={benchmarkRole}
                onValueChange={(val) => {
                  const next = toBenchmarkRole(val);
                  if (!next) return;
                  onPatchRun({
                    isBaseline: next === 'baseline',
                    isSota: next === 'sota',
                  });
                }}
              >
                <SelectTrigger size="sm" aria-label="Benchmark role" className={triggerClass}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                >
                  <SelectItem value="none" className="text-12 rounded-md py-1 px-2">
                    Standard
                  </SelectItem>
                  <SelectItem value="baseline" className="text-12 rounded-md py-1 px-2">
                    Baseline
                  </SelectItem>
                  <SelectItem value="sota" className="text-12 rounded-md py-1 px-2">
                    SOTA
                  </SelectItem>
                </SelectContent>
              </Select>
            ) : (
              <span className="block px-2 h-7 leading-7 truncate text-foreground">
                {benchmarkRole === 'sota'
                  ? 'SOTA'
                  : benchmarkRole === 'baseline'
                    ? 'Baseline'
                    : 'Standard'}
              </span>
            )}
          </dd>
        </div>

        {!hideGroup && (
          <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-2 py-0.5">
            <dt className={labelClass}>Group</dt>
            <dd className="px-2 h-7 leading-7 truncate text-foreground">
              {run.experiment?.name || '—'}
            </dd>
          </div>
        )}

        {(Boolean(run.sweepId) || (editable && groupSweeps.length > 0)) && (
          <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-2 py-0.5">
            <dt className={labelClass}>Sweep</dt>
            <dd className="min-w-0">
              {editable && (groupSweeps.length > 0 || Boolean(run.sweepId)) ? (
                <Select
                  value={run.sweepId ?? NONE_VALUE}
                  onValueChange={(val) =>
                    onPatchRun({ sweepId: val === NONE_VALUE ? null : val })
                  }
                >
                  <SelectTrigger size="sm" aria-label="Linked sweep" className={triggerClass}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    className="w-[var(--radix-select-trigger-width)] max-w-[min(20rem,calc(100vw-2rem))] bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                  >
                    <SelectItem value={NONE_VALUE} className="text-12 rounded-md py-1 px-2">
                      None
                    </SelectItem>
                    {groupSweeps.map((sw) => (
                      <SelectItem key={sw.id} value={sw.id} className="text-12 rounded-md py-1 px-2">
                        {sw.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <span className="block px-2 h-7 leading-7 truncate text-foreground">
                  {groupSweeps.find((sw) => sw.id === run.sweepId)?.name ?? '—'}
                </span>
              )}
            </dd>
          </div>
        )}

        {(Boolean(run.protocolId) || (editable && protocols.length > 0)) && (
          <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-2 py-0.5">
            <dt className={labelClass}>Protocol</dt>
            <dd className="min-w-0">
              {editable && (protocols.length > 0 || Boolean(run.protocolId)) ? (
                <Select
                  value={run.protocolId ?? NONE_VALUE}
                  onValueChange={(val) =>
                    onPatchRun({ protocolId: val === NONE_VALUE ? null : val })
                  }
                >
                  <SelectTrigger size="sm" aria-label="Linked protocol" className={triggerClass}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    className="w-[var(--radix-select-trigger-width)] max-w-[min(20rem,calc(100vw-2rem))] bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                  >
                    <SelectItem value={NONE_VALUE} className="text-12 rounded-md py-1 px-2">
                      None
                    </SelectItem>
                    {protocols.map((p) => (
                      <SelectItem key={p.id} value={p.id} className="text-12 rounded-md py-1 px-2">
                        {p.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <span className="block px-2 h-7 leading-7 truncate text-foreground">
                  {protocols.find((p) => p.id === run.protocolId)?.title ?? '—'}
                </span>
              )}
            </dd>
          </div>
        )}

        <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-2 py-0.5">
          <dt className={labelClass}>Device</dt>
          <dd className="min-w-0">
            {editable ? (
              <Input
                type="text"
                value={deviceDraft}
                placeholder="—"
                aria-label="Run device"
                onFocus={() => setIsDeviceFocused(true)}
                onChange={(e) => setDeviceDraft(e.target.value)}
                onBlur={() => {
                  setIsDeviceFocused(false);
                  if (skipDeviceBlurRef.current) {
                    skipDeviceBlurRef.current = false;
                    return;
                  }
                  commitDevice();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    skipDeviceBlurRef.current = true;
                    setIsDeviceFocused(false);
                    commitDevice();
                    e.currentTarget.blur();
                    queueMicrotask(() => {
                      skipDeviceBlurRef.current = false;
                    });
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    skipDeviceBlurRef.current = true;
                    setIsDeviceFocused(false);
                    setDeviceDraft(run.device ?? '');
                    e.currentTarget.blur();
                    queueMicrotask(() => {
                      skipDeviceBlurRef.current = false;
                    });
                  }
                }}
                className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] w-full h-7 px-2 rounded-md border border-transparent bg-transparent hover:bg-muted focus:bg-background focus:border-primary focus:ring-1 focus:ring-ring text-12 text-foreground placeholder:text-muted-foreground outline-none truncate transition-colors"
              />
            ) : (
              <span className="block px-2 h-7 leading-7 truncate text-foreground">
                {run.device || '—'}
              </span>
            )}
          </dd>
        </div>

        <OverviewGitAndBenchmarkFields
          key={run.id}
          run={run}
          editable={editable}
          labelClass={labelClass}
          onPatchRun={onPatchRun}
        />

        <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-2 py-0.5">
          <dt className={labelClass}>Started</dt>
          <dd className="px-2 h-7 leading-7 tabular-nums text-foreground">
            {formatShortDate(run.startedAt || run.createdAt)}
          </dd>
        </div>

        <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-2 py-0.5">
          <dt className={labelClass}>Duration</dt>
          <dd className="px-2 h-7 leading-7 font-mono tabular-nums text-foreground">
            {formatDuration(run.durationMs)}
          </dd>
        </div>
      </dl>

      <WorkItemLinksBlock
        spaceId={spaceId}
        isProject={isProject}
        run={run}
        canEdit={canEdit}
      />
    </div>
  );
}
