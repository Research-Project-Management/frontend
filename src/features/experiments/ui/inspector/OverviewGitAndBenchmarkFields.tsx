'use client';

import React, { useState } from 'react';
import { ArchivalTag } from '@/shared/components/ui/archival-tag';
import { cn } from '@/shared/lib/utils';
import type { ExperimentRunItem, UpdateRunPayload } from '../../types/run.types';

interface OverviewGitAndBenchmarkFieldsProps {
  run: ExperimentRunItem;
  editable: boolean;
  labelClass: string;
  onPatchRun: (patch: UpdateRunPayload) => void;
}

interface ComputePlatformMeta {
  label: string;
  detail: string;
}

function extractComputePlatform(
  metadata: Record<string, unknown> | null | undefined,
): ComputePlatformMeta | null {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return null;
  const raw = metadata.computePlatform;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const label = typeof rec.label === 'string' ? rec.label.trim() : '';
  if (!label) return null;

  const extra =
    (typeof rec.runtime === 'string' && rec.runtime.trim()) ||
    (typeof rec.runType === 'string' && rec.runType.trim()) ||
    (typeof rec.jobId === 'string' && `#${rec.jobId.trim()}`) ||
    (typeof rec.instance === 'string' && rec.instance.trim()) ||
    '';

  const parts = [label];
  if (extra) parts.push(extra);
  if (typeof rec.partition === 'string' && rec.partition.trim()) {
    parts.push(rec.partition.trim());
  }
  return {
    label,
    detail: parts.join(' · '),
  };
}

export function OverviewGitAndBenchmarkFields({
  run,
  editable,
  labelClass,
  onPatchRun,
}: OverviewGitAndBenchmarkFieldsProps) {
  const [benchmarkDraft, setBenchmarkDraft] = useState(run.benchmarkName ?? '');
  const [isEditingGit, setIsEditingGit] = useState(false);
  const [branchDraft, setBranchDraft] = useState(run.gitBranch ?? '');
  const [commitDraft, setCommitDraft] = useState(run.gitCommit ?? '');

  const runtimeInfo = extractComputePlatform(run.systemMetadata);

  const commitBenchmark = () => {
    if (!editable) return;
    const next = benchmarkDraft.trim() || null;
    if (next !== (run.benchmarkName ?? null)) {
      onPatchRun({ benchmarkName: next });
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

  return (
    <>
      <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-2 py-0.5">
        <dt className={labelClass}>Benchmark</dt>
        <dd className="min-w-0">
          {editable ? (
            <input
              type="text"
              value={benchmarkDraft}
              placeholder="—"
              aria-label="Run benchmark dataset"
              onChange={(e) => setBenchmarkDraft(e.target.value)}
              onBlur={commitBenchmark}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitBenchmark();
                  e.currentTarget.blur();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setBenchmarkDraft(run.benchmarkName ?? '');
                  e.currentTarget.blur();
                }
              }}
              className="w-full h-7 px-2 rounded-md border border-transparent bg-transparent hover:bg-muted focus:bg-background focus:border-primary focus:ring-1 focus:ring-ring text-12 font-mono text-foreground placeholder:font-sans placeholder:text-muted-foreground outline-none truncate transition-colors"
            />
          ) : (
            <span className="block px-2 h-7 leading-7 font-mono truncate text-foreground">
              {run.benchmarkName || '—'}
            </span>
          )}
        </dd>
      </div>

      {(Boolean(run.distributedGroup) || (run.worldSize ?? 1) > 1) && (
        <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-2 py-0.5">
          <dt className={labelClass}>DDP</dt>
          <dd className="px-2 h-7 leading-7 font-mono text-11 tabular-nums truncate text-foreground">
            {`Rank ${run.nodeRank ?? 0}/${run.worldSize ?? 1}`}
            {run.distributedGroup ? ` · ${run.distributedGroup}` : ''}
          </dd>
        </div>
      )}

      {runtimeInfo && (
        <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-2 py-0.5">
          <dt className={labelClass}>Runtime</dt>
          <dd
            className="px-2 h-7 leading-7 truncate text-foreground"
            title={runtimeInfo.detail}
          >
            {runtimeInfo.detail}
          </dd>
        </div>
      )}

      <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-2 py-0.5">
        <dt className={labelClass}>Git</dt>
        <dd className="min-w-0">
          {isEditingGit && editable ? (
            <div
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  commitGit();
                }
              }}
              className="grid grid-cols-2 gap-1.5 min-w-0"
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
                className="w-full min-w-0 h-7 px-2 rounded-md border border-border bg-background focus:border-primary text-11 font-mono text-foreground outline-none"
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
                className="w-full min-w-0 h-7 px-2 rounded-md border border-border bg-background focus:border-primary text-11 font-mono text-foreground outline-none"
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
    </>
  );
}
