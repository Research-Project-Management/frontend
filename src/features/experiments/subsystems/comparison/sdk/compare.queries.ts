import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { experimentKeys } from '../../../sdk/keys';
import { sdkNotify, sdkNotifyError } from '../../../sdk/ports';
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
      sdkNotifyError('Failed to generate LaTeX table', err, 'exp-latex-err');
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
      sdkNotify.success(`Synced table to ${res.filePath}`, {
        id: 'exp-sync-manuscript',
      });
    },
    onError: (err) => {
      sdkNotifyError('Failed to sync table to manuscript', err, 'exp-sync-manuscript-err');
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
      sdkNotifyError('Failed to generate figure', err, 'exp-fig-err');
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
        id: 'exp-sync-manuscript',
      });
    },
    onError: (err) => {
      sdkNotifyError('Failed to sync figure to manuscript', err, 'exp-sync-manuscript-err');
    },
  });
}

export function useExportMacrosMutation(spaceId: string | null) {
  return useMutation({
    mutationFn: (body: { runIds: string[]; metricKeys?: string[]; precision?: number }) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return compareClient.exportMacros(spaceId, body);
    },
    onError: (err) => {
      sdkNotifyError('Failed to generate LaTeX prose macros', err, 'exp-macros-err');
    },
  });
}

export function useSyncMacrosToPageMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      pageId: string;
      runIds: string[];
      metricKeys?: string[];
      targetFilePath?: string;
    }) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return compareClient.syncMacrosToPage(spaceId, body);
    },
    onSuccess: (res) => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.manuscriptSyncs(spaceId) });
      }
      sdkNotify.success(`Synced prose macros to ${res.filePath}`, {
        id: 'exp-sync-manuscript',
      });
    },
    onError: (err) => {
      sdkNotifyError('Failed to sync prose macros', err, 'exp-sync-manuscript-err');
    },
  });
}
