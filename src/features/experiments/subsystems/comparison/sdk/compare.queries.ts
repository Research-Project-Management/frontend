import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { experimentKeys } from '../../../sdk/keys';
import { sdkNotify } from '../../../sdk/ports';
import type {
  CompareMetricDirection,
  ExportFigurePayload,
  ExportLatexPayload,
  SyncFigureToPagePayload,
  SyncLatexToPagePayload,
} from '../types/compare.types';
import { compareClient } from './compare.client';

export function useCompareRunsQuery(
  spaceId: string | null,
  runIds: string[],
  options?: {
    baselineRunId?: string;
    metricDirections?: Record<string, CompareMetricDirection>;
    objectiveKeys?: string[];
  },
) {
  const dirKey = options?.metricDirections
    ? Object.entries(options.metricDirections)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}:${v}`)
        .join(',')
    : '';
  const objKey = options?.objectiveKeys ? [...options.objectiveKeys].sort().join(',') : '';

  return useQuery({
    queryKey: experimentKeys.compare(
      spaceId ?? '',
      runIds,
      dirKey,
      objKey,
      options?.baselineRunId ?? '',
    ),
    queryFn: () => compareClient.compareRuns(spaceId ?? '', runIds, options),
    enabled: Boolean(spaceId && runIds.length >= 2),
  });
}

export function useCompareMetricsMatrixQuery(
  spaceId: string | null,
  runIds: string[],
  maxPoints = 500,
) {
  return useQuery({
    queryKey: experimentKeys.compareMatrix(spaceId ?? '', runIds, maxPoints),
    queryFn: () => compareClient.getMetricsMatrix(spaceId ?? '', runIds, maxPoints),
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

export function useSyncLatexToPageMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: SyncLatexToPagePayload) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return compareClient.syncToPage(spaceId, body);
    },
    onSuccess: (res) => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.manuscriptSyncs(spaceId) });
      }
      sdkNotify.success(`Synced LaTeX table to ${res.filePath}`, {
        id: 'exp-latex-sync-ok',
      });
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to sync table to Page', {
        id: 'exp-latex-sync-err',
      });
    },
  });
}

export function useManuscriptSyncsQuery(spaceId: string | null, enabled = true) {
  return useQuery({
    queryKey: experimentKeys.manuscriptSyncs(spaceId ?? '', 'all'),
    queryFn: () => compareClient.listManuscriptSyncs(spaceId ?? ''),
    enabled: Boolean(spaceId && enabled),
  });
}

export function useExportFigureMutation(spaceId: string | null) {
  return useMutation({
    mutationFn: (body: ExportFigurePayload) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return compareClient.exportFigure(spaceId, body);
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to export figure', {
        id: 'exp-fig-err',
      });
    },
  });
}

export function useSyncFigureToPageMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: SyncFigureToPagePayload) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return compareClient.syncFigureToPage(spaceId, body);
    },
    onSuccess: (res) => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.manuscriptSyncs(spaceId) });
      }
      sdkNotify.success(`Synced figure to ${res.filePath}`, {
        id: 'exp-fig-sync-ok',
      });
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to sync figure to Page', {
        id: 'exp-fig-sync-err',
      });
    },
  });
}
