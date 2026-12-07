'use client';

import React, { useMemo, useState } from 'react';
import { ArchivalTag } from '@/shared/components/ui/archival-tag';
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
import { RunTagsField } from './RunTagsField';
import { WorkItemLinksBlock } from './WorkItemLinksBlock';

const NONE_VALUE = '__none__';

type BenchmarkRole = 'none' | 'baseline' | 'sota';

interface OverviewSectionProps {
  spaceId?: string | null;
  isProject?: boolean;
  run: ExperimentRunItem;
  sweeps?: SweepItem[];
  protocols?: ProtocolItem[];
  canEdit: boolean;
  onPatchRun: (patch: UpdateRunPayload) => void;
}

export function OverviewSection({
  spaceId = null,
  isProject = false,
  run,
  sweeps = [],
  protocols = [],
  canEdit,
  onPatchRun,
}: OverviewSectionProps) {
  const isTrash = Boolean(run.deletedAt);
  const editable = canEdit && !isTrash;

  const [deviceDraft, setDeviceDraft] = useState(run.device ?? '');
  const [isEditingGit, setIsEditingGit] = useState(false);
  const [branchDraft, setBranchDraft] = useState(run.gitBranch ?? '');
  const [commitDraft, setCommitDraft] = useState(run.gitCommit ?? '');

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

  const commitGit = () => {
    setIsEditingGit(false);
    if (!editable) return;
    const nextBranch = branchDraft.trim() || null;
    const nextCommit = commitDraft.trim() || null;
    if (
      nextBranch !== (run.gitBranch ?? null) ||
      nextCommit !== (run.gitCommit ?? null)
    ) {
      onPatchRun({ gitBranch: nextBranch, gitCommit: nextCommit });
    }
  };

  const labelClass =
    'text-11 font-medium text-muted-foreground text-right pr-1 select-none whitespace-nowrap truncate';
  const triggerClass =
    'w-full px-2 text-12 border-transparent bg-transparent hover:bg-muted focus:border-primary shadow-none rounded-md cursor-pointer justify-between data-[size=sm]:h-7';

  return (
    <div className="space-y-2.5 text-12">
      <dl className="space-y-0.5">
        <div className="grid grid-cols-[76px_1fr] items-center gap-2 py-0.5">
          <dt className={labelClass}>Status</dt>
          <dd className="flex items-center gap-2 min-w-0">
            {editable ? (
              <Select
                value={run.status}
                onValueChange={(next) => {
                  if (next !== run.status) onPatchRun({ status: next as RunStatus });
                }}
              >
                <SelectTrigger size="sm" aria-label="Run status" className={triggerClass}>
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
                  <button
                    type="button"
                    onClick={() => onPatchRun({ status: 'failed' })}
                    className="rounded-sm border border-destructive/40 bg-destructive/10 px-1.5 py-0.5 text-10 font-medium text-destructive hover:bg-destructive/15 cursor-pointer"
                  >
                    Mark failed
                  </button>
                )}
              </span>
            )}
          </dd>
        </div>

        <div className="grid grid-cols-[76px_1fr] items-center gap-2 py-0.5">
          <dt className={labelClass}>Role</dt>
          <dd className="min-w-0">
            {editable ? (
              <Select
                value={benchmarkRole}
                onValueChange={(val) => {
                  const next = val as BenchmarkRole;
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

        <div className="grid grid-cols-[76px_1fr] items-center gap-2 py-0.5">
          <dt className={labelClass}>Group</dt>
          <dd className="px-2 h-7 leading-7 truncate text-foreground">
            {run.experiment?.name || '—'}
          </dd>
        </div>

        {(Boolean(run.sweepId) || (editable && groupSweeps.length > 0)) && (
          <div className="grid grid-cols-[76px_1fr] items-center gap-2 py-0.5">
            <dt className={labelClass}>Sweep</dt>
            <dd className="min-w-0">
              {editable && groupSweeps.length > 0 ? (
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
                    className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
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
          <div className="grid grid-cols-[76px_1fr] items-center gap-2 py-0.5">
            <dt className={labelClass}>Protocol</dt>
            <dd className="min-w-0">
              {editable && protocols.length > 0 ? (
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
                    className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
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

        <div className="grid grid-cols-[76px_1fr] items-center gap-2 py-0.5">
          <dt className={labelClass}>Device</dt>
          <dd className="min-w-0">
            {editable ? (
              <input
                type="text"
                value={deviceDraft}
                placeholder="—"
                aria-label="Run device"
                onChange={(e) => setDeviceDraft(e.target.value)}
                onBlur={commitDevice}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitDevice();
                    e.currentTarget.blur();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setDeviceDraft(run.device ?? '');
                    e.currentTarget.blur();
                  }
                }}
                className="w-full h-7 px-2 rounded-md border border-transparent bg-transparent hover:bg-muted focus:bg-background focus:border-primary focus:ring-1 focus:ring-ring text-12 text-foreground placeholder:text-muted-foreground outline-none truncate transition-colors"
              />
            ) : (
              <span className="block px-2 h-7 leading-7 truncate text-foreground">
                {run.device || '—'}
              </span>
            )}
          </dd>
        </div>

        <div className="grid grid-cols-[76px_1fr] items-center gap-2 py-0.5">
          <dt className={labelClass}>Git</dt>
          <dd className="min-w-0">
            {isEditingGit && editable ? (
              <div
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    commitGit();
                  }
                }}
                className="grid grid-cols-2 gap-1.5"
              >
                <input
                  autoFocus
                  type="text"
                  value={branchDraft}
                  placeholder="branch"
                  aria-label="Git branch"
                  onChange={(e) => setBranchDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitGit();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      setBranchDraft(run.gitBranch ?? '');
                      setCommitDraft(run.gitCommit ?? '');
                      setIsEditingGit(false);
                    }
                  }}
                  className="h-7 px-2 rounded-md border border-border bg-background focus:border-primary text-11 font-mono text-foreground outline-none"
                />
                <input
                  type="text"
                  value={commitDraft}
                  placeholder="commit"
                  aria-label="Git commit"
                  onChange={(e) => setCommitDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitGit();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      setBranchDraft(run.gitBranch ?? '');
                      setCommitDraft(run.gitCommit ?? '');
                      setIsEditingGit(false);
                    }
                  }}
                  className="h-7 px-2 rounded-md border border-border bg-background focus:border-primary text-11 font-mono text-foreground outline-none"
                />
              </div>
            ) : (
              <div
                role={editable ? 'button' : undefined}
                tabIndex={editable ? 0 : undefined}
                onClick={() => {
                  if (!editable) return;
                  setBranchDraft(run.gitBranch ?? '');
                  setCommitDraft(run.gitCommit ?? '');
                  setIsEditingGit(true);
                }}
                onKeyDown={(e) => {
                  if (editable && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    setBranchDraft(run.gitBranch ?? '');
                    setCommitDraft(run.gitCommit ?? '');
                    setIsEditingGit(true);
                  }
                }}
                className={cn(
                  'flex items-center gap-1.5 h-7 px-2 rounded-md font-mono text-foreground min-w-0',
                  editable && 'hover:bg-muted cursor-pointer',
                )}
              >
                {run.gitBranch || run.gitCommit ? (
                  <>
                    {run.gitBranch && (
                      <span className="truncate max-w-[110px]">{run.gitBranch}</span>
                    )}
                    {run.gitCommit && (
                      <ArchivalTag value={run.gitCommit.slice(0, 7)} borderless={false} />
                    )}
                  </>
                ) : (
                  <span className="font-sans text-muted-foreground">—</span>
                )}
              </div>
            )}
          </dd>
        </div>

        <div className="grid grid-cols-[76px_1fr] items-center gap-2 py-0.5">
          <dt className={labelClass}>Duration</dt>
          <dd className="px-2 h-7 leading-7 font-mono tabular-nums text-foreground">
            {formatDuration(run.durationMs)}
          </dd>
        </div>

        <div className="grid grid-cols-[76px_1fr] items-center gap-2 py-0.5">
          <dt className={labelClass}>Started</dt>
          <dd className="px-2 h-7 leading-7 tabular-nums text-foreground">
            {formatShortDate(run.startedAt || run.createdAt)}
          </dd>
        </div>

        <RunTagsField
          tags={run.tags ?? []}
          editable={editable}
          onChangeTags={(nextTags) => onPatchRun({ tags: nextTags })}
        />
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
