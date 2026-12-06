import { apiPost } from '@/shared/lib/api';
import type {
  CompareRunsResponse,
  ExportLatexPayload,
  ExportLatexResponse,
  MetricsMatrixResponse,
} from '../types/compare.types';

const basePath = (spaceId: string) =>
  `/api/v1/spaces/${encodeURIComponent(spaceId)}/experiment-runs`;

export const compareClient = {
  compareRuns(spaceId: string, runIds: string[]) {
    return apiPost<CompareRunsResponse>(`${basePath(spaceId)}/compare`, { runIds });
  },
  getMetricsMatrix(spaceId: string, runIds: string[]) {
    return apiPost<MetricsMatrixResponse>(`${basePath(spaceId)}/metrics-matrix`, {
      runIds,
    });
  },
  exportLatex(spaceId: string, body: ExportLatexPayload) {
    return apiPost<ExportLatexResponse>(`${basePath(spaceId)}/export-latex`, body);
  },
};
