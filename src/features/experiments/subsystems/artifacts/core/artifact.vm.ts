import { formatBytes, formatShortDate } from '../../../domain/format.domain';
import { filterArtifacts } from '../domain/artifact.domain';
import type { ArtifactKind, ArtifactStage } from '../types/artifact.types';

export { formatBytes, formatShortDate, filterArtifacts };

export const ARTIFACT_KIND_LABELS: Record<ArtifactKind, string> = {
  dataset: 'Dataset',
  checkpoint: 'Checkpoint',
  notebook: 'Notebook',
  output: 'Output',
};

export const ARTIFACT_STAGE_LABELS: Record<ArtifactStage, string> = {
  production: 'Production',
  staging: 'Staging',
  archived: 'Archived',
};
