'use client';

import React, { useState } from 'react';
import { useParams } from 'next/navigation';
import { BarChart3, Copy, Download, FileText, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { WorkspaceViewTransition } from '@/shared/components/layout/WorkspaceSkeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { Button } from '@/shared/components/ui/button';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { AttentionNeededCard } from '../components/AttentionNeededCard';
import { BreakdownSection } from '../components/BreakdownSection';
import { HealthKpiStrip } from '../components/HealthKpiStrip';
import { MilestoneReadinessCard } from '../components/MilestoneReadinessCard';
import { ThroughputChartCard } from '../components/ThroughputChartCard';
import { useProjectAnalytics } from '../hooks/use-project-analytics';
import { AnalyticsService } from '../services/analytics.service';
import type { ThroughputRange } from '../types/analytics.types';

export function ProjectAnalyticsPage() {
  const params = useParams<{ projectId?: string }>();
  const projectId = params?.projectId ?? '';
  const [range, setRange] = useState<ThroughputRange>('30d');
  const [milestoneId, setMilestoneId] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const {
    summary,
    throughput,
    breakdown,
    isLoadingSummary,
    isLoadingThroughput,
    isLoadingBreakdown,
    isError,
    error,
    refetchAll,
  } = useProjectAnalytics(projectId, range, milestoneId);

  const handleExportReport = async (mode: 'copy' | 'download') => {
    if (!projectId || isExporting) return;
    setIsExporting(true);
    try {
      const report = await AnalyticsService.getWeeklyReport(projectId, 7);
      if (mode === 'copy') {
        await navigator.clipboard.writeText(report.markdown);
        toast.success('Weekly progress report copied');
      } else {
        const blob = new Blob([report.markdown], {
          type: 'text/markdown;charset=utf-8',
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `progress-report-${report.to}.md`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success('Weekly progress report downloaded');
      }
    } catch (_exportErr) {
      // Surface concise failure toast if report generation or clipboard fails
      toast.error('Could not export progress report');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="flex-1 flex min-h-0 flex-col h-full bg-background overflow-hidden">
      <header
        className="h-11 border-b border-border px-3 sm:px-4 flex items-center justify-between gap-2.5 bg-transparent shrink-0 text-13 w-full min-w-0 select-none sticky top-0 z-20"
        style={{ paddingLeft: 'max(0.75rem, var(--header-offset, 0px))' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <BarChart3
            className="size-4 text-foreground shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <h1 className="text-13 font-semibold text-foreground tracking-tight truncate">
            Analytics
          </h1>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              disabled={isExporting || !projectId}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border border-border bg-background text-12 font-medium text-foreground hover:bg-muted disabled:opacity-50 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary shrink-0"
            >
              {isExporting ? (
                <Loader2
                  className="size-3.5 animate-spin shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <FileText className="size-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>Export report</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem
              onClick={() => void handleExportReport('copy')}
              className="text-12 flex items-center gap-2 cursor-pointer"
            >
              <Copy className="size-3.5 text-muted-foreground" />
              <span>Copy Markdown (7d)</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => void handleExportReport('download')}
              className="text-12 flex items-center gap-2 cursor-pointer"
            >
              <Download className="size-3.5 text-muted-foreground" />
              <span>Download .md (7d)</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      {isError ? (
        <WorkspaceErrorState
          title="Unable to load project analytics"
          description={error?.message ?? 'Please try again.'}
          action={
            <Button variant="outline" size="sm" onClick={refetchAll}>
              Retry
            </Button>
          }
        />
      ) : isLoadingSummary || !summary ? (
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-6xl mx-auto space-y-4">
            <Skeleton className="h-24 w-full rounded-md" />
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
              <Skeleton className="h-64 lg:col-span-2 rounded-md" />
              <Skeleton className="h-64 rounded-md" />
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <Skeleton className="h-56 rounded-md" />
              <Skeleton className="h-56 rounded-md" />
            </div>
          </div>
        </div>
      ) : (
        <WorkspaceViewTransition className="flex-1 overflow-y-auto p-4 sm:p-6 w-full">
          <div className="max-w-6xl mx-auto space-y-4">
            <HealthKpiStrip
              projectId={projectId}
              health={summary.health}
              assets={summary.assets}
              milestones={summary.milestones}
            />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 items-start">
              <div className="lg:col-span-2">
                <ThroughputChartCard
                  data={throughput}
                  range={range}
                  onRangeChange={setRange}
                  isLoading={isLoadingThroughput}
                />
              </div>
              <MilestoneReadinessCard
                projectId={projectId}
                milestones={summary.milestones}
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start">
              <AttentionNeededCard
                projectId={projectId}
                items={summary.attentionItems ?? []}
              />
              <BreakdownSection
                data={breakdown}
                milestones={summary.milestones}
                selectedMilestoneId={milestoneId}
                onMilestoneChange={setMilestoneId}
                isLoading={isLoadingBreakdown}
              />
            </div>
          </div>
        </WorkspaceViewTransition>
      )}
    </div>
  );
}

export default ProjectAnalyticsPage;
