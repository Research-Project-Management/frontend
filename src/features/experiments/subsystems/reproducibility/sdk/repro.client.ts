import { apiDelete, apiGet, apiPatch, apiPost } from '@/shared/lib/api';
import type {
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
  listCapsules(spaceId: string) {
    return apiGet<CapsuleItem[]>(`${basePath(spaceId)}/capsules`);
  },
  getCapsuleBundle(spaceId: string, id: string) {
    return apiGet<CapsuleBundleResponse>(
      `${basePath(spaceId)}/capsules/${encodeURIComponent(id)}/bundle`,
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
};
