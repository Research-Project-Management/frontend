import { apiDelete, apiGet, apiPatch, apiPost } from '@/shared/lib/api';
import { downloadFileAuthorized } from '@/shared/lib/file-client';
import type {
  AuditChainResponse,
  CapsuleAttestationPayload,
  CapsuleAttestationResponse,
  CapsuleBundleResponse,
  CapsuleItem,
  CreateCapsulePayload,
  CreateProtocolPayload,
  ProtocolItem,
  ProtocolStep,
} from '../types/repro.types';

const basePath = (spaceId: string) =>
  `/api/v1/spaces/${encodeURIComponent(spaceId)}/experiment-governance`;

export const reproClient = {
  listProtocols(spaceId: string) {
    return apiGet<ProtocolItem[]>(`${basePath(spaceId)}/protocols`);
  },
  createProtocol(spaceId: string, body: CreateProtocolPayload) {
    return apiPost<ProtocolItem>(`${basePath(spaceId)}/protocols`, body);
  },
  updateProtocolSteps(spaceId: string, id: string, steps: ProtocolStep[]) {
    return apiPatch<ProtocolItem>(
      `${basePath(spaceId)}/protocols/${encodeURIComponent(id)}/steps`,
      { steps },
    );
  },
  deleteProtocol(spaceId: string, id: string) {
    return apiDelete<{ deleted: boolean }>(
      `${basePath(spaceId)}/protocols/${encodeURIComponent(id)}`,
    );
  },
  listCapsules(spaceId: string, runId?: string) {
    const qs = runId ? `?runId=${encodeURIComponent(runId)}` : '';
    return apiGet<CapsuleItem[]>(`${basePath(spaceId)}/capsules${qs}`);
  },
  getCapsuleBundle(spaceId: string, id: string) {
    return apiGet<CapsuleBundleResponse>(
      `${basePath(spaceId)}/capsules/${encodeURIComponent(id)}/bundle`,
    );
  },
  downloadCapsuleArchive(spaceId: string, id: string, filename: string) {
    return downloadFileAuthorized(
      `${basePath(spaceId)}/capsules/${encodeURIComponent(id)}/archive`,
      filename,
    );
  },
  createCapsule(spaceId: string, body: CreateCapsulePayload) {
    return apiPost<CapsuleItem>(`${basePath(spaceId)}/capsules`, body);
  },
  deleteCapsule(spaceId: string, id: string) {
    return apiDelete<{ deleted: boolean }>(
      `${basePath(spaceId)}/capsules/${encodeURIComponent(id)}`,
    );
  },
  attestCapsule(spaceId: string, id: string, body: CapsuleAttestationPayload) {
    return apiPost<CapsuleAttestationResponse>(
      `${basePath(spaceId)}/capsules/${encodeURIComponent(id)}/attest`,
      body,
    );
  },
  listAuditLogs(spaceId: string, entityId?: string) {
    const qs = entityId ? `?entityId=${encodeURIComponent(entityId)}` : '';
    return apiGet<AuditChainResponse>(`${basePath(spaceId)}/audit-logs${qs}`);
  },
};
