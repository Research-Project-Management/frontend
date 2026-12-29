export const MAX_COMPARE_URL_RUNS = 20;

export const EXPERIMENTS_CATALOG_VIEW_IDS: ReadonlySet<string> = new Set([
  'all-runs',
  'starred',
  'benchmarks',
  'trash',
]);

export interface BuildExperimentsHrefOptions {
  spaceId?: string | null;
  view?: string | null;
  groupId?: string | null;
  runId?: string | null;
  compareRunIds?: readonly string[] | null;
}

const PERSONAL_SCOPE_ALIASES = new Set(['personal', 'user']);
const PROJECT_EXPERIMENTS_PATH_PATTERN = /^\/spaces\/[^/]+\/experiments(\/|$)/;

export function isProjectExperimentsPathname(pathname: string | null | undefined): boolean {
  return Boolean(pathname && PROJECT_EXPERIMENTS_PATH_PATTERN.test(pathname));
}

export function isExperimentsPathname(pathname: string | null | undefined): boolean {
  return pathname === '/experiments' || isProjectExperimentsPathname(pathname);
}

/**
 * Normalizes compare run IDs by trimming whitespace, dropping empty values,
 * preserving first-seen order without duplicates, and capping length.
 */
export function normalizeCompareUrlRunIds(
  ids: readonly string[] | null | undefined,
): string[] {
  if (!ids || ids.length === 0) return [];
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const raw of ids) {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    normalized.push(trimmed);
    if (normalized.length >= MAX_COMPARE_URL_RUNS) break;
  }
  return normalized;
}

/**
 * Builds a canonical, URI-encoded `/experiments` or `/spaces/[spaceId]/experiments`
 * href while enforcing view-scoped query parameter invariants.
 */
export function buildExperimentsHref(options?: BuildExperimentsHrefOptions): string {
  const rawScope = options?.spaceId;
  const trimmedScope = rawScope?.trim() || '';
  const cleanSpaceId =
    trimmedScope && !PERSONAL_SCOPE_ALIASES.has(trimmedScope.toLowerCase()) ? trimmedScope : '';
  const basePath = cleanSpaceId
    ? `/spaces/${encodeURIComponent(cleanSpaceId)}/experiments`
    : '/experiments';

  const rawView = options?.view?.trim() || '';
  const effectiveView = rawView || 'all-runs';
  const params = new URLSearchParams();

  if (effectiveView !== 'all-runs') {
    params.set('view', effectiveView);
  }

  const cleanGroupId = options?.groupId?.trim() || '';
  if (cleanGroupId && effectiveView === 'all-runs') {
    params.set('groupId', cleanGroupId);
  }

  const cleanRunId = options?.runId?.trim() || '';
  if (cleanRunId && EXPERIMENTS_CATALOG_VIEW_IDS.has(effectiveView)) {
    params.set('runId', cleanRunId);
  }

  if (effectiveView === 'compare-runs') {
    const compareIds = normalizeCompareUrlRunIds(options?.compareRunIds);
    if (compareIds.length > 0) {
      params.set('runs', compareIds.join(','));
    }
  }

  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}
