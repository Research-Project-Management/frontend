import { contractDeletePath, contractGetPath, contractPatchPath, contractPostPath } from '@/shared/lib/contract-api';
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

export const reproClient = {
  listProtocols(spaceId: string) {
    return contractGetPath('/api/v1/spaces/{spaceId}/experiment-governance/protocols', { spaceId } as never) as Promise<ProtocolItem[]>;
  },
  createProtocol(spaceId: string, body: CreateProtocolPayload) {
    return contractPostPath('/api/v1/spaces/{spaceId}/experiment-governance/protocols', { spaceId } as never, body as never) as Promise<ProtocolItem>;
  },
  updateProtocolSteps(spaceId: string, id: string, steps: ProtocolStep[]) {
    return contractPatchPath('/api/v1/spaces/{spaceId}/experiment-governance/protocols/{id}/steps', { spaceId, id } as never, { steps } as never) as Promise<ProtocolItem>;
  },
  deleteProtocol(spaceId: string, id: string) {
    return contractDeletePath('/api/v1/spaces/{spaceId}/experiment-governance/protocols/{id}', { spaceId, id } as never) as Promise<{ deleted: boolean }>;
  },
  listCapsules(spaceId: string, runId?: string) {
    return contractGetPath('/api/v1/spaces/{spaceId}/experiment-governance/capsules', { spaceId } as never, { params: { runId } }) as Promise<CapsuleItem[]>;
  },
  getCapsuleBundle(spaceId: string, id: string) {
    return contractGetPath('/api/v1/spaces/{spaceId}/experiment-governance/capsules/{id}/bundle', { spaceId, id } as never) as Promise<CapsuleBundleResponse>;
  },
  downloadCapsuleArchive(spaceId: string, id: string, filename: string) {
    return downloadFileAuthorized(
      `/api/v1/spaces/${encodeURIComponent(spaceId)}/experiment-governance/capsules/${encodeURIComponent(id)}/archive`,
      filename,
    );
  },
  createCapsule(spaceId: string, body: CreateCapsulePayload) {
    return contractPostPath('/api/v1/spaces/{spaceId}/experiment-governance/capsules', { spaceId } as never, body as never) as Promise<CapsuleItem>;
  },
  deleteCapsule(spaceId: string, id: string) {
    return contractDeletePath('/api/v1/spaces/{spaceId}/experiment-governance/capsules/{id}', { spaceId, id } as never) as Promise<{ deleted: boolean }>;
  },
  attestCapsule(spaceId: string, id: string, body: CapsuleAttestationPayload) {
    return contractPostPath('/api/v1/spaces/{spaceId}/experiment-governance/capsules/{id}/attest', { spaceId, id } as never, body as never) as Promise<CapsuleAttestationResponse>;
  },
  listAuditLogs(spaceId: string, entityId?: string) {
    return contractGetPath('/api/v1/spaces/{spaceId}/experiment-governance/audit-logs', { spaceId } as never, { params: { entityId } }) as Promise<AuditChainResponse>;
  },
};
