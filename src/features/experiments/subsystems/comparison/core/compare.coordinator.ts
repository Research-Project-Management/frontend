'use client';

import { useMemo } from 'react';
import {
  buildManuscriptPageHref,
  openCompanionWithExperimentPrompt,
} from '../../../core/adapters/ai.adapter';
import { copyTextWithFeedback } from '../../../core/adapters/env.adapter';
import { experimentsNotify } from '../../../core/adapters/notify.adapter';
import { ensureExperimentsPortsRegistered } from '../../../core/coordinator/ports.bootstrap';
import { useExperimentsUIStore } from '../../../core/store/ui.store';
import { useExperimentManuscriptPagesQuery } from '../../../sdk/queries/group.queries';
import {
  useCompareMetricsMatrixQuery,
  useCompareRunsQuery,
  useExportFigureMutation,
  useExportLatexMutation,
  useExportMacrosMutation,
  useManuscriptSyncsQuery,
  useSyncFigureToPageMutation,
  useSyncLatexToPageMutation,
  useSyncMacrosToPageMutation,
} from '../sdk/compare.queries';
import type { CompareMetricDirection } from '../types/compare.types';

ensureExperimentsPortsRegistered();

export function useCompareRunsCoordinator(
  spaceId: string | null,
  isProject = false,
  options?: {
    baselineRunId?: string;
    metricDirections?: Record<string, CompareMetricDirection>;
    objectiveKeys?: string[];
    maxPoints?: number;
  },
) {
  const compareRunIds = useExperimentsUIStore((s) => s.compareRunIds);
  const searchQuery = useExperimentsUIStore((s) => s.searchQuery);

  const query = useCompareRunsQuery(spaceId, compareRunIds, {
    baselineRunId: options?.baselineRunId,
    metricDirections: options?.metricDirections,
    objectiveKeys: options?.objectiveKeys,
  });
  const matrixQuery = useCompareMetricsMatrixQuery(
    spaceId,
    compareRunIds,
    options?.maxPoints ?? 500,
  );
  const syncsQuery = useManuscriptSyncsQuery(spaceId, compareRunIds.length >= 2);
  const relevantSyncs = useMemo(() => {
    const all = syncsQuery.data ?? [];
    if (compareRunIds.length === 0) return all;
    const sel = new Set(compareRunIds);
    return all.filter((s) => s.runIds.some((rid) => sel.has(rid)));
  }, [syncsQuery.data, compareRunIds]);

  const analyzeComparisonWithAi = () => {
    if (compareRunIds.length < 2) return;
    openCompanionWithExperimentPrompt(
      `Compare the selected experiment runs (${compareRunIds.join(', ')}) using Welford multi-seed statistics, single-factor ablation deltas against the baseline, and multi-objective Pareto optimality. Highlight the strongest trade-offs and recommend the next hyperparameter experiment.`,
      spaceId,
      isProject,
    );
  };

  return {
    selectedRunIds: compareRunIds,
    searchQuery,
    data: query.data ?? null,
    metricsMatrix: matrixQuery.data ?? null,
    manuscriptSyncs: relevantSyncs,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    analyzeComparisonWithAi,
  };
}

export function useLatexExportCoordinator(
  spaceId: string | null,
  isProject = false,
  enabled = true,
) {
  const mutation = useExportLatexMutation(spaceId);
  const macrosMutation = useExportMacrosMutation(spaceId);
  const syncMutation = useSyncLatexToPageMutation(spaceId);
  const syncMacrosMutation = useSyncMacrosToPageMutation(spaceId);
  const pageScope = isProject && spaceId ? spaceId : 'personal';
  const pagesQuery = useExperimentManuscriptPagesQuery(spaceId ? pageScope : null, enabled);

  const copyLatex = async (latex: string) => {
    const ok = await copyTextWithFeedback(latex);
    if (ok) {
      experimentsNotify.success('Copied LaTeX source', { id: 'exp-clipboard' });
    } else {
      experimentsNotify.error('Failed to copy to clipboard', { id: 'exp-clipboard' });
    }
  };

  const downloadTex = (latex: string, filename = 'experiment-results.tex') => {
    if (typeof window === 'undefined') return;
    const blob = new Blob([latex], { type: 'text/x-tex;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    experimentsNotify.success(`Exported ${filename}`, { id: 'exp-export-tex' });
  };

  return {
    generateLatex: mutation.mutateAsync,
    generateMacros: macrosMutation.mutateAsync,
    isGenerating: mutation.isPending || macrosMutation.isPending,
    syncToPage: syncMutation.mutateAsync,
    syncMacrosToPage: syncMacrosMutation.mutateAsync,
    isSyncingToPage: syncMutation.isPending || syncMacrosMutation.isPending,
    manuscriptPages: pagesQuery.data ?? [],
    buildPageHref: (pageId: string, fileId?: string | null) =>
      buildManuscriptPageHref(pageId, spaceId, isProject, fileId),
    copyLatex,
    downloadTex,
  };
}

export function useFigureExportCoordinator(
  spaceId: string | null,
  isProject = false,
  enabled = true,
) {
  const exportMutation = useExportFigureMutation(spaceId);
  const syncMutation = useSyncFigureToPageMutation(spaceId);
  const pageScope = isProject && spaceId ? spaceId : 'personal';
  const pagesQuery = useExperimentManuscriptPagesQuery(spaceId ? pageScope : null, enabled);

  const downloadFigureFile = (
    content: string,
    filename: string,
    format: 'pgfplots' | 'svg',
  ) => {
    if (typeof window === 'undefined') return;
    const mime =
      format === 'svg' ? 'image/svg+xml;charset=utf-8' : 'text/x-tex;charset=utf-8';
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    experimentsNotify.success(`Exported ${filename}`, { id: 'exp-export-figure' });
  };

  return {
    exportFigure: exportMutation.mutateAsync,
    isExportingFigure: exportMutation.isPending,
    syncFigureToPage: syncMutation.mutateAsync,
    isSyncingFigure: syncMutation.isPending,
    manuscriptPages: pagesQuery.data ?? [],
    buildPageHref: (pageId: string, fileId?: string | null) =>
      buildManuscriptPageHref(pageId, spaceId, isProject, fileId),
    downloadFigureFile,
  };
}
