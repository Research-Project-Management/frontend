'use client';

import React, { useMemo, useState } from 'react';
import { Award, Check, Flag, Pencil, Star, X } from 'lucide-react';
import { ArchivalTag } from '@/shared/components/ui/archival-tag';
import { Input } from '@/shared/components/ui/input';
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

const NONE_VALUE = '__none__';

interface OverviewSectionProps {
  run: ExperimentRunItem;
  sweeps?: SweepItem[];
  protocols?: ProtocolItem[];
  canEdit: boolean;
  onPatchRun: (patch: UpdateRunPayload) => void;
}

export function OverviewSection({
  run,
  sweeps = [],
  protocols = [],
  canEdit,
  onPatchRun,
}: OverviewSectionProps) {
  const isTrash = Boolean(run.deletedAt);
  const editable = canEdit && !isTrash;

  const [isEditingEnv, setIsEditingEnv] = useState(false);
  const [deviceDraft, setDeviceDraft] = useState(run.device ?? '');
  const [branchDraft, setBranchDraft] = useState(run.gitBranch ?? '');
  const [commitDraft, setCommitDraft] = useState(run.gitCommit ?? '');

  const groupSweeps = useMemo(
    () => sweeps.filter((sw) => sw.experimentId === run.experimentId),
    [sweeps, run.experimentId],
  );

  const handleSaveEnv = () => {
    onPatchRun({
      device: deviceDraft.trim() || null,
      gitBranch: branchDraft.trim() || null,
      gitCommit: commitDraft.trim() || null,
    });
    setIsEditingEnv(false);
  };

  return (
    <div className="space-y-3 text-12">
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={!editable}
            onClick={() => onPatchRun({ isStarred: !run.isStarred })}
            className={cn(
              'inline-flex h-6 items-center gap-1 rounded-sm border px-2 text-11 font-medium transition-colors',
              run.isStarred
                ? 'border-warning/40 bg-warning/10 text-warning'
                : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
              editable ? 'cursor-pointer' : 'cursor-default opacity-70',
            )}
          >
            <Star
              className={cn('size-3 shrink-0', run.isStarred && 'fill-warning')}
              strokeWidth={1.5}
            />
            <span>Starred</span>
          </button>

          <button
            type="button"
            disabled={!editable}
            onClick={() => onPatchRun({ isBaseline: !run.isBaseline })}
            className={cn(
              'inline-flex h-6 items-center gap-1 rounded-sm border px-2 text-11 font-medium transition-colors',
              run.isBaseline
                ? 'border-foreground/30 bg-muted text-foreground'
                : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
              editable ? 'cursor-pointer' : 'cursor-default opacity-70',
            )}
          >
            <Flag className="size-3 shrink-0" strokeWidth={1.5} />
            <span>Baseline</span>
          </button>

          <button
            type="button"
            disabled={!editable}
            onClick={() => onPatchRun({ isSota: !run.isSota })}
            className={cn(
              'inline-flex h-6 items-center gap-1 rounded-sm border px-2 text-11 font-medium transition-colors',
              run.isSota
                ? 'border-primary/35 bg-primary/10 text-primary'
                : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
              editable ? 'cursor-pointer' : 'cursor-default opacity-70',
            )}
          >
            <Award className="size-3 shrink-0" strokeWidth={1.5} />
            <span>SOTA</span>
          </button>
        </div>

        {editable && !isEditingEnv && (
          <button
            type="button"
            onClick={() => {
              setDeviceDraft(run.device ?? '');
              setBranchDraft(run.gitBranch ?? '');
              setCommitDraft(run.gitCommit ?? '');
              setIsEditingEnv(true);
            }}
            aria-label="Edit device and Git metadata"
            className="size-6 inline-flex items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer shrink-0"
          >
            <Pencil className="size-3" strokeWidth={1.5} />
          </button>
        )}
      </div>

      <dl className="space-y-1.5">
        <div className="grid grid-cols-[84px_1fr] items-center gap-2 py-0.5">
          <dt className="text-muted-foreground">Status</dt>
          <dd>
            {editable ? (
              <Select
                value={run.status}
                onValueChange={(next) => {
                  if (next !== run.status) onPatchRun({ status: next as RunStatus });
                }}
              >
                <SelectTrigger
                  aria-label="Run status"
                  className="h-6 w-auto inline-flex gap-1.5 px-1.5 -ml-1.5 text-12 border-transparent bg-transparent hover:bg-muted shadow-none rounded-sm cursor-pointer"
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
              <RunStatusGlyph status={run.status} />
            )}
          </dd>
        </div>

        <div className="grid grid-cols-[84px_1fr] items-center gap-2 py-0.5">
          <dt className="text-muted-foreground">Group</dt>
          <dd className="truncate text-foreground">{run.experiment?.name || '—'}</dd>
        </div>

        <div className="grid grid-cols-[84px_1fr] items-center gap-2 py-0.5">
          <dt className="text-muted-foreground">Sweep</dt>
          <dd className="min-w-0">
            {editable && groupSweeps.length > 0 ? (
              <Select
                value={run.sweepId ?? NONE_VALUE}
                onValueChange={(val) =>
                  onPatchRun({ sweepId: val === NONE_VALUE ? null : val })
                }
              >
                <SelectTrigger
                  aria-label="Linked sweep"
                  className="h-6 w-full px-1.5 -ml-1.5 text-12 border-transparent bg-transparent hover:bg-muted shadow-none rounded-sm cursor-pointer"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                >
                  <SelectItem value={NONE_VALUE} className="text-12 rounded-md py-1 px-2">
                    —
                  </SelectItem>
                  {groupSweeps.map((sw) => (
                    <SelectItem key={sw.id} value={sw.id} className="text-12 rounded-md py-1 px-2">
                      {sw.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <span className="truncate text-foreground">
                {groupSweeps.find((sw) => sw.id === run.sweepId)?.name ?? '—'}
              </span>
            )}
          </dd>
        </div>

        <div className="grid grid-cols-[84px_1fr] items-center gap-2 py-0.5">
          <dt className="text-muted-foreground">Protocol</dt>
          <dd className="min-w-0">
            {editable && protocols.length > 0 ? (
              <Select
                value={run.protocolId ?? NONE_VALUE}
                onValueChange={(val) =>
                  onPatchRun({ protocolId: val === NONE_VALUE ? null : val })
                }
              >
                <SelectTrigger
                  aria-label="Linked protocol"
                  className="h-6 w-full px-1.5 -ml-1.5 text-12 border-transparent bg-transparent hover:bg-muted shadow-none rounded-sm cursor-pointer"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                >
                  <SelectItem value={NONE_VALUE} className="text-12 rounded-md py-1 px-2">
                    —
                  </SelectItem>
                  {protocols.map((p) => (
                    <SelectItem key={p.id} value={p.id} className="text-12 rounded-md py-1 px-2">
                      {p.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <span className="truncate text-foreground">
                {protocols.find((p) => p.id === run.protocolId)?.title ?? '—'}
              </span>
            )}
          </dd>
        </div>

        {isEditingEnv ? (
          <div className="space-y-2 rounded-md border border-border bg-muted/20 p-2 my-1">
            <Input
              value={deviceDraft}
              onChange={(e) => setDeviceDraft(e.target.value)}
              placeholder="Device (e.g. RTX 4090)"
              aria-label="Run device"
              className="h-7 text-11 font-mono bg-background border-border rounded-sm"
            />
            <div className="grid grid-cols-2 gap-1.5">
              <Input
                value={branchDraft}
                onChange={(e) => setBranchDraft(e.target.value)}
                placeholder="Branch"
                aria-label="Git branch"
                className="h-7 text-11 font-mono bg-background border-border rounded-sm"
              />
              <Input
                value={commitDraft}
                onChange={(e) => setCommitDraft(e.target.value)}
                placeholder="Commit SHA"
                aria-label="Git commit"
                className="h-7 text-11 font-mono bg-background border-border rounded-sm"
              />
            </div>
            <div className="flex justify-end gap-1">
              <button
                type="button"
                onClick={() => setIsEditingEnv(false)}
                aria-label="Cancel metadata edit"
                className="inline-flex h-6 items-center gap-1 rounded-sm px-2 text-11 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
              >
                <X className="size-3" strokeWidth={1.5} />
                <span>Cancel</span>
              </button>
              <button
                type="button"
                onClick={handleSaveEnv}
                aria-label="Save metadata edit"
                className="inline-flex h-6 items-center gap-1 rounded-sm bg-primary px-2 text-11 font-medium text-primary-foreground hover:bg-primary/90 cursor-pointer"
              >
                <Check className="size-3" strokeWidth={1.5} />
                <span>Save</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-[84px_1fr] items-center gap-2 py-0.5">
              <dt className="text-muted-foreground">Device</dt>
              <dd className="font-mono text-foreground truncate">{run.device || '—'}</dd>
            </div>

            <div className="grid grid-cols-[84px_1fr] items-center gap-2 py-0.5">
              <dt className="text-muted-foreground">Git</dt>
              <dd className="flex items-center gap-1.5 font-mono text-foreground min-w-0">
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
                  <span className="text-muted-foreground">—</span>
                )}
              </dd>
            </div>
          </>
        )}

        <div className="grid grid-cols-[84px_1fr] items-center gap-2 py-0.5">
          <dt className="text-muted-foreground">Duration</dt>
          <dd className="font-mono tabular-nums text-foreground">
            {formatDuration(run.durationMs)}
          </dd>
        </div>

        <div className="grid grid-cols-[84px_1fr] items-center gap-2 py-0.5">
          <dt className="text-muted-foreground">Started</dt>
          <dd className="font-mono tabular-nums text-foreground">
            {formatShortDate(run.startedAt || run.createdAt)}
          </dd>
        </div>
      </dl>

      {run.artifacts && run.artifacts.length > 0 && (
        <div className="space-y-1.5 border-t border-border pt-2.5">
          <p className="text-11 font-medium text-muted-foreground">Artifact Lineage</p>
          <div className="space-y-1">
            {run.artifacts.map((link) => (
              <div
                key={`${link.artifact.id}-${link.role}`}
                className="flex items-center justify-between gap-2 rounded-sm border border-border bg-muted/30 px-2 py-1 text-11"
              >
                <span className="truncate text-foreground">
                  {link.artifact.name}{' '}
                  <span className="font-mono text-muted-foreground">
                    v{link.artifact.version.replace(/^v/, '')}
                  </span>
                </span>
                <span className="shrink-0 font-mono text-10 uppercase text-muted-foreground">
                  {link.role}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
