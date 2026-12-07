export interface ProtocolStep {
  stepNumber: number;
  title: string;
  duration?: string;
  commandOrAction: string;
  expectedOutput?: string;
  isVerified: boolean;
}

export interface ProtocolItem {
  id: string;
  spaceId: string;
  code: string;
  title: string;
  version: string;
  doi: string | null;
  abstract: string | null;
  steps: ProtocolStep[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateProtocolPayload {
  code: string;
  title: string;
  version?: string;
  doi?: string;
  abstract?: string;
  steps?: ProtocolStep[];
}

export interface CapsuleItem {
  id: string;
  spaceId: string;
  runId: string;
  name: string;
  gitCommit: string | null;
  dockerDigest: string | null;
  baseImage: string | null;
  pythonVersion: string | null;
  cudaVersion: string | null;
  reproCommand?: string | null;
  manifest: {
    schemaVersion?: string;
    generatedAt?: string;
    run?: {
      id?: string;
      name?: string;
      status?: string;
      hyperparameters?: Record<string, unknown>;
      summaryMetrics?: Record<string, unknown>;
    };
    code?: {
      gitBranch?: string | null;
      gitCommit?: string | null;
    };
    environment?: Record<string, unknown>;
    artifacts?: Array<Record<string, unknown>>;
    completeness?: {
      score: number;
      functionalScore?: number;
      reusableScore?: number;
      badges?: Array<'artifacts_functional' | 'artifacts_reusable'>;
      missing: string[];
    };
  };
  createdAt: string;
}

export interface CapsuleBundleResponse {
  id: string;
  name: string;
  filenameSlug: string;
  manifestJson: string;
  readmeMarkdown: string;
  files?: Record<string, string>;
}

export interface CreateCapsulePayload {
  runId: string;
  name: string;
  dockerDigest?: string;
  baseImage?: string;
  pythonVersion?: string;
  cudaVersion?: string;
  reproCommand?: string;
}
