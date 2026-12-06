import type { AcmDomainId } from './run.types';

export interface ExperimentItem {
  id: string;
  spaceId: string;
  code: string;
  name: string;
  domain?: AcmDomainId;
  hypothesis: string | null;
  paperRefId: string | null;
  protocolId: string | null;
  createdById: string;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  _count?: { runs: number };
}

export interface CreateGroupPayload {
  code: string;
  name: string;
  domain?: AcmDomainId;
  hypothesis?: string;
  protocolId?: string;
}

export interface UpdateGroupPayload {
  name?: string;
  domain?: AcmDomainId;
  hypothesis?: string | null;
  protocolId?: string | null;
}
