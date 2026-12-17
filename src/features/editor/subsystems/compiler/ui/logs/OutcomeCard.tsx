'use client';

/**
 * CompileOutcomeCard.tsx
 *
 * Dedicated outcome card displayed at the top of CompilerLogs for non-clean
 * build outcomes (timedout, terminated, validation-problems, clsi-unavailable,
 * stopped-on-first-error, code-check-blocked, offline-queued, or zero-diagnostic failure).
 */

import React from 'react';
import {
  AlertTriangle,
  Ban,
  CloudOff,
  Clock,
  RefreshCw,
  ShieldAlert,
  Trash2,
  WifiOff,
  ArrowRight,
} from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import type {
  CompileOutcome,
  CompileValidationIssue,
  DiagnosticsSummary,
} from '@/features/editor/domain/types/compiler.types';
import { Button } from '@/shared/components/ui/button';

export interface CompileOutcomeCardProps {
  outcome?: CompileOutcome | null;
  errorCount: number;
  errorMessage?: string | null;
  hasPdf?: boolean;
  hasRawLog?: boolean;
  validationIssues?: CompileValidationIssue[];
  summary?: DiagnosticsSummary | null;
  onCompile?: () => void;
  onClearCacheAndCompile?: () => void;
  onJumpToFirstError?: () => void;
  className?: string;
}

export const CompileOutcomeCard = React.memo(function CompileOutcomeCard({
  outcome,
  errorCount,
  errorMessage,
  hasPdf = false,
  hasRawLog = false,
  validationIssues,
  summary,
  onCompile,
  onClearCacheAndCompile,
  onJumpToFirstError,
  className,
}: CompileOutcomeCardProps) {
  if (!outcome) {
    return null;
  }

  // When outcome is clean success and no diagnostics were capped, omit card
  const hasSummaryNotice = Boolean(summary?.truncated);

  if (outcome === 'success' && errorCount === 0 && !hasSummaryNotice) {
    return null;
  }

  // If failure already has parsed diagnostics and no summary notice, banner/list handles it
  if (outcome === 'failure' && errorCount > 0 && !hasSummaryNotice) {
    return null;
  }

  let title = '';
  let description = errorMessage || '';
  let tone: 'error' | 'warning' | 'neutral' = 'warning';
  let Icon: React.ComponentType<{ className?: string }> = AlertTriangle;

  switch (outcome) {
    case 'timedout':
      title = 'Compilation timed out';
      description =
        description ||
        'LaTeX took too long to finish. Check for infinite macro loops, large uncached figures, or clear cache and retry.';
      tone = 'error';
      Icon = Clock;
      break;
    case 'terminated':
      title = 'Compilation stopped';
      description = description || 'The compile run was cancelled before completion.';
      tone = 'neutral';
      Icon = Ban;
      break;
    case 'validation-problems':
      title = 'Cannot compile project';
      description =
        description ||
        'Resolve project structure, missing main file, or oversized asset issues below before compiling.';
      tone = 'error';
      Icon = ShieldAlert;
      break;
    case 'clsi-unavailable':
      title = 'Compiler service unavailable';
      description =
        description ||
        'Could not reach the LaTeX compile service. Your files remain safe; retry in a moment.';
      tone = 'error';
      Icon = CloudOff;
      break;
    case 'code-check-blocked':
      title = 'Auto-compile paused by Code Check';
      description =
        description ||
        'A hard syntax error was detected locally. Fix the highlighted syntax issue or click Compile anyway to force a build.';
      tone = 'warning';
      Icon = ShieldAlert;
      break;
    case 'rate-limited':
      title = 'Compilation paused — rate limit or high load';
      description =
        description ||
        'Too many compile requests arrived in a short window or background auto-compile was deferred under load. Retry in a moment.';
      tone = 'warning';
      Icon = Clock;
      break;
    case 'offline-queued':
      title = 'Offline — compile queued';
      description =
        description ||
        'Network connection is offline. Compilation will resume automatically once connectivity returns.';
      tone = 'neutral';
      Icon = WifiOff;
      break;
    case 'stopped-on-first-error':
      title = 'Stopped on first fatal error';
      description =
        description ||
        'Compilation halted at the first TeX error. Cascading follow-up messages are suppressed.';
      tone = 'error';
      Icon = AlertTriangle;
      break;
    case 'failure':
      if (errorCount === 0) {
        if (hasPdf) {
          title = 'Compiled with non-fatal issues';
          description =
            description ||
            'A PDF was generated, though the compiler exited with a non-zero status.';
          tone = 'warning';
          Icon = AlertTriangle;
        } else {
          title = 'Compilation failed';
          description =
            description ||
            (hasRawLog
              ? 'Compilation exited with an error without structured LaTeX diagnostics. Inspect the raw output.log below.'
              : 'Compilation exited with an error. Try clearing the cache and recompiling.');
          tone = 'error';
          Icon = AlertTriangle;
        }
      }
      break;
    case 'success':
      if (hasSummaryNotice) {
        title = 'Build completed with filtered notices';
        tone = 'neutral';
      }
      break;
  }

  if (!title && !hasSummaryNotice) {
    return null;
  }

  const toneClasses =
    tone === 'error'
      ? 'border-destructive/25 bg-destructive/10 text-destructive'
      : tone === 'warning'
        ? 'border-warning/25 bg-warning/10 text-warning'
        : 'border-border bg-muted/40 text-foreground';

  return (
    <div
      data-testid="compile-outcome-card"
      data-outcome={outcome}
      className={cn(
        'rounded-md border px-3.5 py-2.5 text-xs space-y-2',
        toneClasses,
        className,
      )}
    >
      {title && (
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            <Icon className="size-4 shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-0.5">
              <div className="font-semibold leading-tight">{title}</div>
              {description && (
                <p className="text-11 opacity-85 leading-relaxed break-words">
                  {description}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {outcome === 'code-check-blocked' && onJumpToFirstError && (
              <Button variant="ghost"
                type="button"
                onClick={onJumpToFirstError}
                className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-2 text-inherit whitespace-normal inline-flex items-center gap-1 rounded border border-current/25 px-2 py-1 text-11 font-medium hover:bg-background/50 transition-colors cursor-pointer"
              >
                <span>Jump to error</span>
                <ArrowRight className="size-3" />
              </Button>
            )}
            {onCompile &&
              (outcome === 'timedout' ||
                outcome === 'terminated' ||
                outcome === 'clsi-unavailable' ||
                outcome === 'rate-limited' ||
                outcome === 'code-check-blocked' ||
                outcome === 'offline-queued') && (
                <Button variant="ghost"
                  type="button"
                  onClick={onCompile}
                  className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-2 text-inherit whitespace-normal inline-flex items-center gap-1 rounded border border-current/25 px-2 py-1 text-11 font-medium hover:bg-background/50 transition-colors cursor-pointer"
                >
                  <RefreshCw className="size-3" />
                  <span>
                    {outcome === 'code-check-blocked' ? 'Compile anyway' : 'Retry compile'}
                  </span>
                </Button>
              )}
            {onClearCacheAndCompile && (outcome === 'timedout' || (outcome === 'failure' && errorCount === 0)) && (
              <Button variant="ghost"
                type="button"
                onClick={onClearCacheAndCompile}
                className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-2 text-inherit whitespace-normal inline-flex items-center gap-1 rounded border border-current/25 px-2 py-1 text-11 font-medium hover:bg-background/50 transition-colors cursor-pointer"
              >
                <Trash2 className="size-3" />
                <span>Clear cache &amp; retry</span>
              </Button>
            )}
          </div>
        </div>
      )}

      {validationIssues && validationIssues.length > 0 && (
        <ul className="space-y-1 border-t border-current/15 pt-1.5 text-11 font-mono">
          {validationIssues.map((issue, idx) => {
            const detail =
              issue.code === 'mainFile'
                ? issue.mainFile
                : issue.code === 'conflictedPaths'
                  ? issue.paths.join(', ')
                  : issue.offendingFiles.map((file) => file.path).join(', ');
            const showDetailPrefix = Boolean(detail && !issue.message.includes(detail));
            return (
              <li key={`${issue.code}-${idx}`} className="flex items-start gap-1.5">
                <span className="break-words">
                  {showDetailPrefix ? `${detail}: ` : ''}
                  {issue.message}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {hasSummaryNotice && summary?.truncated && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-11 opacity-85 border-t border-current/15 pt-1.5">
          <span>
            Diagnostics list capped ({summary.totalErrors} errors, {summary.totalWarnings} warnings, {summary.totalBadboxes} bad boxes detected before cap).
          </span>
        </div>
      )}
    </div>
  );
});

export default CompileOutcomeCard;
