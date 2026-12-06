import { useMutation, useQuery } from '@tanstack/react-query';
import { experimentKeys } from '../../../sdk/keys';
import { sdkNotify } from '../../../sdk/ports';
import type { ExportLatexPayload } from '../types/compare.types';
import { compareClient } from './compare.client';

export function useCompareRunsQuery(spaceId: string | null, runIds: string[]) {
  return useQuery({
    queryKey: experimentKeys.compare(spaceId ?? '', runIds),
    queryFn: () => compareClient.compareRuns(spaceId ?? '', runIds),
    enabled: Boolean(spaceId && runIds.length >= 2),
  });
}

export function useCompareMetricsMatrixQuery(spaceId: string | null, runIds: string[]) {
  return useQuery({
    queryKey: experimentKeys.compareMatrix(spaceId ?? '', runIds),
    queryFn: () => compareClient.getMetricsMatrix(spaceId ?? '', runIds),
    enabled: Boolean(spaceId && runIds.length >= 2),
  });
}

export function useExportLatexMutation(spaceId: string | null) {
  return useMutation({
    mutationFn: (body: ExportLatexPayload) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return compareClient.exportLatex(spaceId, body);
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to generate LaTeX table', {
        id: 'exp-latex-err',
      });
    },
  });
}
