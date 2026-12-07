import { apiGet, apiPost } from '@/shared/lib/api';
import type {
  CompareMetricDirection,
  CompareRunsResponse,
  ExportFigurePayload,
  ExportFigureResponse,
  ExportLatexPayload,
  ExportLatexResponse,
  ManuscriptSyncItem,
  MetricsMatrixResponse,
  SyncFigureToPagePayload,
  SyncFigureToPageResponse,
  SyncLatexToPagePayload,
  SyncLatexToPageResponse,
} from '../types/compare.types';

const basePath = (spaceId: string) =>
  `/api/v1/spaces/${encodeURIComponent(spaceId)}/experiment-runs`;

export const compareClient = {
  compareRuns(
    spaceId: string,
    runIds: string[],
    options?: {
      baselineRunId?: string;
      metricDirections?: Record<string, CompareMetricDirection>;
      objectiveKeys?: string[];
    },
  ) {
    return apiPost<CompareRunsResponse>(`${basePath(spaceId)}/compare`, {
      runIds,
      ...(options?.baselineRunId ? { baselineRunId: options.baselineRunId } : {}),
      ...(options?.metricDirections && Object.keys(options.metricDirections).length > 0
        ? { metricDirections: options.metricDirections }
        : {}),
      ...(options?.objectiveKeys && options.objectiveKeys.length > 0
        ? { objectiveKeys: options.objectiveKeys }
        : {}),
    });
  },
  getMetricsMatrix(spaceId: string, runIds: string[], maxPoints = 500) {
    return apiPost<MetricsMatrixResponse>(`${basePath(spaceId)}/metrics-matrix`, {
      runIds,
      maxPoints,
    });
  },
  exportLatex(spaceId: string, body: ExportLatexPayload) {
    return apiPost<ExportLatexResponse>(`${basePath(spaceId)}/export-latex`, body);
  },
  syncToPage(spaceId: string, body: SyncLatexToPagePayload) {
    return apiPost<SyncLatexToPageResponse>(`${basePath(spaceId)}/sync-to-page`, body);
  },
  exportFigure(spaceId: string, body: ExportFigurePayload) {
    return apiPost<ExportFigureResponse>(`${basePath(spaceId)}/export-figure`, body);
  },
  syncFigureToPage(spaceId: string, body: SyncFigureToPagePayload) {
    return apiPost<SyncFigureToPageResponse>(
      `${basePath(spaceId)}/sync-figure-to-page`,
      body,
    );
  },
  listManuscriptSyncs(
    spaceId: string,
    params?: { pageId?: string; experimentId?: string; runId?: string },
  ) {
    const qs = new URLSearchParams();
    if (params?.pageId) qs.set('pageId', params.pageId);
    if (params?.experimentId) qs.set('experimentId', params.experimentId);
    if (params?.runId) qs.set('runId', params.runId);
    const query = qs.toString();
    return apiGet<ManuscriptSyncItem[]>(
      `${basePath(spaceId)}/manuscript-syncs${query ? `?${query}` : ''}`,
    );
  },
  syncMacrosToPage(
    spaceId: string,
    body: {
      pageId: string;
      runIds: string[];
      metricKeys?: string[];
      targetFilePath?: string;
    },
  ) {
    return apiPost<{
      pageId: string;
      fileId: string;
      filePath: string;
      contentHash: string;
      latex: string;
    }>(`${basePath(spaceId)}/sync-macros-to-page`, body);
  },
  exportMacros(
    spaceId: string,
    body: {
      runIds: string[];
      metricKeys?: string[];
      precision?: number;
    },
  ) {
    return apiPost<ExportLatexResponse>(`${basePath(spaceId)}/export-macros`, body);
  },
  syncAllPageArtifacts(spaceId: string, pageId: string) {
    return apiPost<{
      pageId: string;
      syncedCount: number;
      syncedPaths: string[];
    }>(`${basePath(spaceId)}/sync-all-page-artifacts`, { pageId });
  },
};
