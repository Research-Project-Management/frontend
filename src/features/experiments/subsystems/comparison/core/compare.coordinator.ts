'use client';

import { useMemo } from 'react';
import { copyTextWithFeedback } from '../../../core/adapters/env.adapter';
import { experimentsNotify } from '../../../core/adapters/notify.adapter';
import { ensureExperimentsPortsRegistered } from '../../../core/coordinator/ports.bootstrap';
import { useExperimentsUIStore } from '../../../core/store/ui.store';
import {
  useCompareMetricsMatrixQuery,
  useCompareRunsQuery,
  useExportLatexMutation,
} from '../sdk/compare.queries';

ensureExperimentsPortsRegistered();

export function useCompareRunsCoordinator(spaceId: string | null) {
  const selectedRunIdsSet = useExperimentsUIStore((s) => s.selectedRunIds);
  const searchQuery = useExperimentsUIStore((s) => s.searchQuery);

  const selectedRunIds = useMemo(() => Array.from(selectedRunIdsSet), [selectedRunIdsSet]);
  const query = useCompareRunsQuery(spaceId, selectedRunIds);
  const matrixQuery = useCompareMetricsMatrixQuery(spaceId, selectedRunIds);

  return {
    selectedRunIds,
    searchQuery,
    data: query.data ?? null,
    metricsMatrix: matrixQuery.data ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  };
}

export function useLatexExportCoordinator(spaceId: string | null) {
  const mutation = useExportLatexMutation(spaceId);

  const copyLatex = async (latex: string) => {
    const ok = await copyTextWithFeedback(latex);
    if (ok) {
      experimentsNotify.success('Copied LaTeX table to clipboard', {
        id: 'exp-latex-copy',
      });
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
  };

  return {
    generateLatex: mutation.mutateAsync,
    isGenerating: mutation.isPending,
    copyLatex,
    downloadTex,
  };
}
