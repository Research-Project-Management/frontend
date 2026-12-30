import {
  getCanonicalActiveSpaceId,
  getCanonicalPersonalSpaceId,
  isPersonalSpaceId,
} from '@/shared/lib/space-scope';

export interface SdkPageScopeState {
  spaceId?: string | null;
  projectId?: string | null;
  rootPageId?: string | null;
  parentPageId?: string | null;
  currentPage?: {
    id?: string | null;
    spaceId?: string | null;
    projectId?: string | null;
  } | null;
}

let sdkPageScopeReader: (() => SdkPageScopeState | undefined) | null = null;

export function registerSdkPageScopeReader(
  reader: () => SdkPageScopeState | undefined,
): void {
  sdkPageScopeReader = reader;
}

export function getSdkPageScopeState(): SdkPageScopeState | undefined {
  return sdkPageScopeReader?.();
}

export function resolveSdkSpaceId(explicitSpaceId?: string | null): string {
  const scope = getSdkPageScopeState();
  const explicit = explicitSpaceId?.trim() || '';

  if (explicit && isPersonalSpaceId(explicit)) {
    return (
      getCanonicalPersonalSpaceId() ||
      (scope?.spaceId?.trim() && !isPersonalSpaceId(scope.spaceId) ? scope.spaceId.trim() : '') ||
      explicit
    );
  }

  const knownScopeSpaceId =
    (scope?.spaceId?.trim() && !isPersonalSpaceId(scope.spaceId) ? scope.spaceId.trim() : '') ||
    (scope?.currentPage?.spaceId?.trim() && !isPersonalSpaceId(scope.currentPage.spaceId)
      ? scope.currentPage.spaceId.trim()
      : '') ||
    (scope?.projectId?.trim() && !isPersonalSpaceId(scope.projectId) ? scope.projectId.trim() : '') ||
    (scope?.currentPage?.projectId?.trim() && !isPersonalSpaceId(scope.currentPage.projectId)
      ? scope.currentPage.projectId.trim()
      : '');

  const isExplicitKnownPageId =
    Boolean(explicit) &&
    explicit !== knownScopeSpaceId &&
    (explicit === scope?.rootPageId?.trim() ||
      explicit === scope?.parentPageId?.trim() ||
      explicit === scope?.currentPage?.id?.trim());

  const candidate =
    (!isExplicitKnownPageId ? explicit : '') ||
    knownScopeSpaceId ||
    getCanonicalActiveSpaceId() ||
    getCanonicalPersonalSpaceId() ||
    'personal';

  if (isPersonalSpaceId(candidate)) {
    return getCanonicalPersonalSpaceId() || candidate;
  }
  return candidate;
}

export function buildSpaceDocUrl(
  base: string,
  docId: string,
  suffix = '',
  explicitSpaceId?: string | null,
): string {
  const spaceId = resolveSdkSpaceId(explicitSpaceId);
  return `${base}/spaces/${encodeURIComponent(spaceId)}/docs/${encodeURIComponent(docId)}${suffix}`;
}
