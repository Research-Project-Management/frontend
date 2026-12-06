import type {
  ArtifactItem,
  ArtifactKind,
  ArtifactStage,
} from '../types/artifact.types';

export function filterArtifacts(
  artifacts: readonly ArtifactItem[],
  params: {
    kind?: ArtifactKind | null;
    stage?: ArtifactStage | null;
    query?: string;
  },
): ArtifactItem[] {
  const q = params.query?.trim().toLowerCase() ?? '';
  return artifacts.filter((art) => {
    if (params.kind && art.kind !== params.kind) return false;
    if (params.stage && art.stage !== params.stage) return false;
    if (!q) return true;
    return (
      art.name.toLowerCase().includes(q) ||
      art.version.toLowerCase().includes(q) ||
      (art.format?.toLowerCase().includes(q) ?? false) ||
      (art.sha256?.toLowerCase().includes(q) ?? false) ||
      (art.description?.toLowerCase().includes(q) ?? false)
    );
  });
}
