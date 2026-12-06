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
