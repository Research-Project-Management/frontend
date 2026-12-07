import type { AcmDomainId, ConclusionStatus } from './common.types';

export type { ConclusionStatus };

export interface DeletionImpactInfo {
  runCount: number;
  capsuleCount: number;
  manuscriptSyncCount: number;
  affectedPaths: string[];
}

export interface ExperimentItem {
  id: string;
  spaceId: string;
  code: string;
  name: string;
  domain?: AcmDomainId;
  hypothesis: string | null;
  conclusionStatus?: ConclusionStatus;
  conclusionSummary?: string | null;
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
  conclusionStatus?: ConclusionStatus;
  conclusionSummary?: string;
  protocolId?: string;
  paperRefId?: string;
}

export interface UpdateGroupPayload {
  name?: string;
  domain?: AcmDomainId;
  hypothesis?: string | null;
  conclusionStatus?: ConclusionStatus;
  conclusionSummary?: string | null;
  protocolId?: string | null;
  paperRefId?: string | null;
}

export interface LibraryPaperOption {
  id: string;
  title: string;
  year: number | null;
  venue: string | null;
  doi: string | null;
  arxivId: string | null;
}

export interface ProjectWorkItemOption {
  id: string;
  identifier: string | null;
  sequenceId: number;
  title: string;
  priority: string;
  state: { name: string; color: string; group: string } | null;
}

export interface ExperimentWorkItemLink {
  id: string;
  workItemId: string;
  entityId: string;
  title: string | null;
  workItem: ProjectWorkItemOption;
}

export interface ManuscriptPageOption {
  id: string;
  title: string;
  updatedAt?: string;
}
