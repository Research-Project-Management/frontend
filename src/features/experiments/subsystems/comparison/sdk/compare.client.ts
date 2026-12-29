import { contractGetPath, contractPostPath } from '@/shared/lib/contract-api';
import type {
  CompareMetricDirection,
  CompareRunsResponse,
  ExportFigurePayload,
  ExportFigureResponse,
  ExportLatexPayload,
  ExportLatexResponse,
  MetricsMatrixResponse,
  PageSyncItem,
  SyncFigureToPagePayload,
  SyncFigureToPageResponse,
  SyncLatexToPagePayload,
  SyncLatexToPageResponse,
} from '../types/compare.types';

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
    return contractPostPath('/api/v1/spaces/{spaceId}/experiment-runs/compare', { spaceId } as never, {
      runIds,
      ...(options?.baselineRunId ? { baselineRunId: options.baselineRunId } : {}),
      ...(options?.metricDirections && Object.keys(options.metricDirections).length > 0
        ? { metricDirections: options.metricDirections }
        : {}),
      ...(options?.objectiveKeys && options.objectiveKeys.length > 0
        ? { objectiveKeys: options.objectiveKeys }
        : {}),
    } as never) as Promise<CompareRunsResponse>;
  },
  getMetricsMatrix(spaceId: string, runIds: string[], maxPoints = 500) {
    return contractPostPath('/api/v1/spaces/{spaceId}/experiment-runs/metrics-matrix', { spaceId } as never, { runIds, maxPoints } as never) as Promise<MetricsMatrixResponse>;
  },
  exportLatex(spaceId: string, body: ExportLatexPayload) {
    return contractPostPath('/api/v1/spaces/{spaceId}/experiment-runs/export-latex', { spaceId } as never, body as never) as Promise<ExportLatexResponse>;
  },
  syncToPage(spaceId: string, body: SyncLatexToPagePayload) {
    return contractPostPath('/api/v1/spaces/{spaceId}/experiment-runs/sync-to-page', { spaceId } as never, body as never) as Promise<SyncLatexToPageResponse>;
  },
  exportFigure(spaceId: string, body: ExportFigurePayload) {
    return contractPostPath('/api/v1/spaces/{spaceId}/experiment-runs/export-figure', { spaceId } as never, body as never) as Promise<ExportFigureResponse>;
  },
  syncFigureToPage(spaceId: string, body: SyncFigureToPagePayload) {
    return contractPostPath('/api/v1/spaces/{spaceId}/experiment-runs/sync-figure-to-page', { spaceId } as never, body as never) as Promise<SyncFigureToPageResponse>;
  },
  listPageSyncs(
    spaceId: string,
    params?: { pageId?: string; experimentId?: string; runId?: string },
  ) {
    return contractGetPath('/api/v1/spaces/{spaceId}/experiment-runs/page-syncs', { spaceId } as never, { params }) as Promise<PageSyncItem[]>;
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
    return contractPostPath('/api/v1/spaces/{spaceId}/experiment-runs/sync-macros-to-page', { spaceId } as never, body as never) as Promise<{
      pageId: string;
      fileId: string;
      filePath: string;
      contentHash: string;
      latex: string;
    }>;
  },
  exportMacros(
    spaceId: string,
    body: {
      runIds: string[];
      metricKeys?: string[];
      precision?: number;
    },
  ) {
    return contractPostPath('/api/v1/spaces/{spaceId}/experiment-runs/export-macros', { spaceId } as never, body as never) as Promise<ExportLatexResponse>;
  },
  syncAllPageArtifacts(spaceId: string, pageId: string) {
    return contractPostPath('/api/v1/spaces/{spaceId}/experiment-runs/sync-all-page-artifacts', { spaceId } as never, { pageId } as never) as Promise<{
      pageId: string;
      syncedCount: number;
      syncedPaths: string[];
    }>;
  },
};
