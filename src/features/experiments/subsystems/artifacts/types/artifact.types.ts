export type ArtifactKind = 'dataset' | 'checkpoint' | 'notebook' | 'output';
export type ArtifactStage = 'staging' | 'production' | 'archived';
export type ArtifactRole = 'input' | 'output';

export interface ArtifactRunLinkItem {
  id: string;
  runId: string;
  role: ArtifactRole;
  run?: {
    id: string;
    name: string;
    status: string;
  };
}

export interface ArtifactItem {
  id: string;
  spaceId: string;
  fileNodeId: string | null;
  kind: ArtifactKind;
  name: string;
  version: string;
  format: string | null;
  sizeBytes: string | number;
  sha256: string | null;
  stage: ArtifactStage;
  description: string | null;
  createdAt: string;
  updatedAt: string;
  runLinks?: ArtifactRunLinkItem[];
  _count?: { runLinks: number };
}

export interface CreateArtifactPayload {
  fileNodeId?: string;
  kind: ArtifactKind;
  name: string;
  version?: string;
  format?: string;
  sizeBytes?: number;
  sha256?: string;
  stage?: ArtifactStage;
  description?: string;
}

export interface ArtifactDownloadInfo {
  url: string;
  filename: string;
  sizeBytes: number;
  sha256: string | null;
}

export interface LinkArtifactPayload {
  artifactId: string;
  runId: string;
  role: ArtifactRole;
}

export interface PresignArtifactPayload {
  filename: string;
  mimeType?: string;
  sizeBytes: number;
  sha256?: string;
  kind: ArtifactKind;
  name?: string;
  version?: string;
  format?: string;
  stage?: ArtifactStage;
  description?: string;
  runId?: string;
  role?: ArtifactRole;
}

export interface PresignArtifactResponse {
  deduplicated: boolean;
  mode: 'instant_cas' | 'single' | 'multipart';
  artifact?: ArtifactItem;
  storageKey?: string;
  uploadUrl?: string | null;
  sessionId?: string;
  partSize?: number;
  totalParts?: number;
  parts?: Array<{ partNumber: number; uploadUrl: string }>;
}

export interface CompleteArtifactPayload extends PresignArtifactPayload {
  mode: 'single' | 'multipart';
  storageKey?: string;
  sessionId?: string;
  parts?: Array<{ partNumber: number; etag: string }>;
}
