/**
 * root-document-inference.ts
 *
 * Path Normalization & Multi-Root Document Inference Engine for LaTeX Projects.
 * Implements a declarative GoF Chain of Responsibility over DAG topology:
 *   1. `pinnedMainFileRule` (`options.pinnedMainFile` / `options.explicitPinnedMainFile`)
 *   2. `activeStandaloneRule` (`rebuttal.tex` / `supplement.tex` with `\documentclass`, `!isSubfile`, `inDegree === 0`)
 *   3. `activeSubfileRule` (`\documentclass[main.tex]{subfiles}` -> parent or standalone)
 *   4. `activeIncludedChildAncestorRule` (`chapters/ch01.tex` -> walks `getAffectedAncestors` up to root, preferring `projectDefaultMainFile`)
 *   5. `projectDefaultMainFileRule` (`explicitMainFile` / `serverRootDocPath`)
 *   6. `canonicalFilenameRule` -> `soleRootCandidateRule` -> `maxOutDegreeFallbackRule`
 */

export type RootInferredBy =
  | 'explicit'
  | 'active-standalone'
  | 'subfile'
  | 'subfile-parent'
  | 'dag-backtracking'
  | 'heuristic'
  | 'fallback';

export interface InferRootOptions {
  subfileStandalone?: boolean;
  /** When true, `explicitMainFile` acts as a user-pinned target overriding standalone active files. */
  pinnedMainFile?: boolean;
  /** Explicit session-pinned compile target path overriding auto-inference. */
  explicitPinnedMainFile?: string | null;
}

export interface LatexGraphNodeView {
  id: string;
  path: string;
  title: string;
  hasDocumentClass: boolean;
  hasBeginDocument?: boolean;
  isSubfile: boolean;
  subfileParentPath: string | null;
  includes: string[];
  inDegree: number;
  outDegree: number;
}

export interface RootInferenceGraphPort<TNode extends LatexGraphNodeView = LatexGraphNodeView> {
  readonly nodes: ReadonlyMap<string, TNode>;
  readonly forwardEdges: ReadonlyMap<string, ReadonlySet<string>>;
  readonly reverseEdges: ReadonlyMap<string, ReadonlySet<string>>;
  readonly pathToIdMap: ReadonlyMap<string, string>;
  readonly serverRootDocPath: string | null;
  readonly serverRootFileId: string | null;
  resolveNormalizedPath(idOrPath: string): string | null;
  getAffectedAncestors(fileIdOrPath: string): Set<string>;
  resolveSubfileParent(node: TNode): TNode | null;
}

export interface RootInferenceResult {
  rootPath: string;
  rootFileId?: string;
  inferredBy: RootInferredBy;
  hasCycleWarning: boolean;
}

interface RootInferenceContext {
  readonly graph: RootInferenceGraphPort;
  readonly projectDefaultMainFile?: string | null;
  readonly pinnedMainFileTarget?: string | null;
  readonly options: InferRootOptions;
  readonly hasCycleWarning: boolean;
  readonly normalizedActive: string | null;
  readonly activeNode: LatexGraphNodeView | null;
  readonly isBibActive: boolean;
}

type RootInferenceRule = (ctx: RootInferenceContext) => RootInferenceResult | null;

const SURROUNDING_QUOTES_RE = /^["']|["']$/g;
const COMPILE_DIR_PREFIX_RE = /^.*\/compiles\/[0-9a-zA-Z_-]+(?:-[0-9a-zA-Z_-]+)?\/(?:\.\/)?/;
const SIMPLE_COMPILE_PREFIX_RE = /^\/?compile\//;
const PREAMBLE_FILENAME_RE = /preamble|macros?\.tex|settings\.tex|setup\.tex|config\.tex/i;
const CANONICAL_ROOT_FILENAME_RE = /^(main|ms|thesis|paper|document|index|root)\.tex$/i;
const COMMON_ROOT_FILENAME_RE = /^(thesis|paper|document|index|root|ms)\.tex$/i;

export function cleanRawLatexSlashes(rawPath: string): string {
  let clean = rawPath
    .trim()
    .replace(SURROUNDING_QUOTES_RE, '')
    .replace(/\\/g, '/')
    .replace(/\/+/g, '/')
    .replace(COMPILE_DIR_PREFIX_RE, '')
    .replace(SIMPLE_COMPILE_PREFIX_RE, '');
  while (clean.startsWith('./')) clean = clean.slice(2);
  while (clean.startsWith('/')) clean = clean.slice(1);
  return clean;
}

/**
 * Segment-boundary path matcher: prevents `a.tex` from false-matching `ba.tex` or `sub_a.tex`.
 */
export function matchesPathAtSegmentBoundary(candidatePath: string, queryPath: string): boolean {
  const cand = cleanRawLatexSlashes(candidatePath);
  const query = cleanRawLatexSlashes(queryPath);
  if (!cand || !query) return false;
  return cand === query || cand.endsWith(`/${query}`) || query.endsWith(`/${cand}`);
}

export function normalizeLatexPath(rawPath: string, defaultExt = '.tex'): string {
  if (!rawPath) return '';
  let clean = cleanRawLatexSlashes(rawPath);
  if (!clean) return '';
  const filename = clean.slice(clean.lastIndexOf('/') + 1);
  if (!filename.includes('.')) {
    clean = `${clean}${defaultExt.startsWith('.') ? defaultExt : `.${defaultExt}`}`;
  }
  return clean;
}

export function resolveRelativeLatexPath(baseDir: string, targetPath: string, defaultExt = '.tex'): string {
  if (!targetPath) return '';
  let cleanTarget = targetPath.trim().replace(SURROUNDING_QUOTES_RE, '').replace(/\\/g, '/');
  while (cleanTarget.startsWith('./')) cleanTarget = cleanTarget.slice(2);
  if (cleanTarget.startsWith('/')) return normalizeLatexPath(cleanTarget.slice(1), defaultExt);
  if (!baseDir || baseDir === '.' || baseDir === '/') return normalizeLatexPath(cleanTarget, defaultExt);

  const resolved: string[] = [];
  for (const part of `${baseDir}/${cleanTarget}`.split('/').filter(Boolean)) {
    if (part === '.') continue;
    if (part === '..') {
      if (resolved.length > 0 && resolved[resolved.length - 1] !== '..') resolved.pop();
    } else resolved.push(part);
  }
  return normalizeLatexPath(resolved.join('/'), defaultExt);
}

export function isPreambleLikeNode(
  node: LatexGraphNodeView,
  graph: Pick<RootInferenceGraphPort, 'nodes' | 'reverseEdges'>,
): boolean {
  if (PREAMBLE_FILENAME_RE.test(node.path)) return true;
  if (node.hasDocumentClass && !node.hasBeginDocument) {
    if (node.inDegree > 0) {
      for (const parentPath of graph.reverseEdges.get(node.path) || []) {
        if (graph.nodes.get(parentPath)?.hasBeginDocument) return true;
      }
    }
    for (const other of graph.nodes.values()) {
      if (other.path !== node.path && other.hasBeginDocument) return true;
    }
  }
  return false;
}

function includesDocClassPreamble(
  node: LatexGraphNodeView,
  graph: Pick<RootInferenceGraphPort, 'nodes' | 'forwardEdges'>,
): boolean {
  if (!node.hasBeginDocument || node.hasDocumentClass) return false;
  for (const target of graph.forwardEdges.get(node.path) || []) {
    const t = graph.nodes.get(target);
    if (t && t.hasDocumentClass && !t.hasBeginDocument) return true;
  }
  return false;
}

function scoreAncestorRootCandidate(
  node: LatexGraphNodeView,
  graph: RootInferenceGraphPort,
  normalizedDefaultMain: string | null,
): number {
  const defaultBonus =
    normalizedDefaultMain && matchesPathAtSegmentBoundary(node.path, normalizedDefaultMain)
      ? 200
      : 0;
  return (
    defaultBonus +
    (includesDocClassPreamble(node, graph) ? 60 : 0) +
    (node.hasBeginDocument ? 100 : 0) -
    (isPreambleLikeNode(node, graph) ? 150 : 0) -
    node.inDegree * 10 +
    node.outDegree * 2
  );
}

function scoreHeuristicRootCandidate(
  path: string,
  node: LatexGraphNodeView,
  graph: RootInferenceGraphPort,
): number {
  let score =
    50 +
    (node.inDegree === 0 ? 30 : 0) +
    (node.hasBeginDocument ? 80 : 0) +
    (node.hasDocumentClass ? 40 : 0) +
    (includesDocClassPreamble(node, graph) ? 60 : 0);
  const baseName = path.slice(path.lastIndexOf('/') + 1).toLowerCase();
  if (baseName === 'main.tex') score += 100;
  else if (COMMON_ROOT_FILENAME_RE.test(baseName)) score += 70;
  if (!path.includes('/')) score += 20;
  score += node.outDegree * 2;
  if (isPreambleLikeNode(node, graph) && (!node.hasBeginDocument || node.inDegree > 0)) score -= 150;
  return score;
}

const makeRes = (
  rootPath: string,
  rootFileId: string | undefined,
  inferredBy: RootInferredBy,
  hasCycleWarning: boolean,
): RootInferenceResult => ({ rootPath, rootFileId, inferredBy, hasCycleWarning });

function resolveExplicitCandidateInGraph(
  candidateMainFile: string | null | undefined,
  graph: RootInferenceGraphPort,
  hasCycleWarning: boolean,
): RootInferenceResult | null {
  if (!candidateMainFile) return null;
  const normalizedExplicit = normalizeLatexPath(candidateMainFile);
  if (!normalizedExplicit) return null;

  const exactNode = graph.nodes.get(normalizedExplicit);
  if (exactNode && !isPreambleLikeNode(exactNode, graph)) {
    return makeRes(normalizedExplicit, graph.pathToIdMap.get(normalizedExplicit) ?? exactNode.id, 'explicit', hasCycleWarning);
  }
  for (const [path, node] of graph.nodes) {
    if ((path === normalizedExplicit || path.endsWith(`/${normalizedExplicit}`)) && !isPreambleLikeNode(node, graph)) {
      return makeRes(node.path, node.id, 'explicit', hasCycleWarning);
    }
  }
  if (graph.nodes.size === 0) {
    return makeRes(normalizedExplicit, graph.pathToIdMap.get(normalizedExplicit), 'explicit', hasCycleWarning);
  }
  if (
    graph.serverRootDocPath &&
    (graph.serverRootDocPath === normalizedExplicit ||
      graph.serverRootDocPath.endsWith(`/${normalizedExplicit}`))
  ) {
    const rootId =
      graph.pathToIdMap.get(graph.serverRootDocPath) ||
      graph.pathToIdMap.get(normalizedExplicit) ||
      graph.serverRootFileId ||
      undefined;
    return makeRes(graph.serverRootDocPath, rootId, 'explicit', hasCycleWarning);
  }
  return null;
}

// 1. User-pinned compile target override (ONLY when explicitly pinned)
const pinnedMainFileRule: RootInferenceRule = ({ pinnedMainFileTarget, graph, hasCycleWarning }) =>
  resolveExplicitCandidateInGraph(pinnedMainFileTarget, graph, hasCycleWarning);

// 2. Active standalone LaTeX root (`rebuttal.tex`, `supplement.tex`, `main.tex`)
const activeStandaloneRule: RootInferenceRule = ({
  activeNode,
  isBibActive,
  graph,
  hasCycleWarning,
}) => {
  if (
    !isBibActive &&
    activeNode &&
    !activeNode.isSubfile &&
    activeNode.inDegree === 0 &&
    (activeNode.hasDocumentClass || includesDocClassPreamble(activeNode, graph)) &&
    !isPreambleLikeNode(activeNode, graph)
  ) {
    return makeRes(activeNode.path, activeNode.id, 'active-standalone', hasCycleWarning);
  }
  return null;
};

// 3. Active `\documentclass[...]{subfiles}` child
const activeSubfileRule: RootInferenceRule = ({
  activeNode,
  isBibActive,
  options,
  graph,
  hasCycleWarning,
}) => {
  if (!isBibActive && activeNode && activeNode.isSubfile) {
    if (!options.subfileStandalone) {
      const parent = graph.resolveSubfileParent(activeNode);
      if (parent) return makeRes(parent.path, parent.id, 'subfile-parent', hasCycleWarning);
    }
    return makeRes(activeNode.path, activeNode.id, 'subfile', hasCycleWarning);
  }
  return null;
};

// 4. Included child chapter (`chapters/ch01.tex`) -> walk DAG ancestors, preferring projectDefaultMainFile
const activeIncludedChildAncestorRule: RootInferenceRule = ({
  normalizedActive,
  projectDefaultMainFile,
  graph,
  hasCycleWarning,
}) => {
  if (!normalizedActive) return null;
  const rootAncestors = Array.from(graph.getAffectedAncestors(normalizedActive))
    .map((p) => graph.nodes.get(p))
    .filter((n): n is LatexGraphNodeView =>
      Boolean(
        n &&
          !n.path.endsWith('.bib') &&
          (n.hasDocumentClass || n.hasBeginDocument) &&
          !isPreambleLikeNode(n, graph),
      ),
    );
  if (rootAncestors.length === 0) return null;
  const normDefault =
    projectDefaultMainFile
      ? normalizeLatexPath(projectDefaultMainFile)
      : graph.serverRootDocPath
        ? normalizeLatexPath(graph.serverRootDocPath)
        : null;
  const scoreByPath = new Map<string, number>();
  for (const candidate of rootAncestors) {
    scoreByPath.set(candidate.path, scoreAncestorRootCandidate(candidate, graph, normDefault));
  }
  rootAncestors.sort(
    (a, b) => (scoreByPath.get(b.path) ?? 0) - (scoreByPath.get(a.path) ?? 0),
  );
  const best = rootAncestors[0]!;
  return makeRes(best.path, best.id || graph.pathToIdMap.get(best.path), 'dag-backtracking', hasCycleWarning);
};

// 5. Project default main file (`explicitMainFile` / `serverRootDocPath`)
const projectDefaultMainFileRule: RootInferenceRule = ({
  projectDefaultMainFile,
  graph,
  hasCycleWarning,
}) => {
  const fromExplicit = resolveExplicitCandidateInGraph(projectDefaultMainFile, graph, hasCycleWarning);
  if (fromExplicit) return fromExplicit;
  if (graph.serverRootDocPath) {
    const fromServer = resolveExplicitCandidateInGraph(graph.serverRootDocPath, graph, hasCycleWarning);
    if (fromServer) return fromServer;
  }
  return null;
};

function collectValidRootCandidates(graph: RootInferenceGraphPort): LatexGraphNodeView[] {
  const candidates: LatexGraphNodeView[] = [];
  for (const [path, node] of graph.nodes) {
    if (path.endsWith('.bib') || node.isSubfile) continue;
    if (!(node.hasDocumentClass || node.hasBeginDocument)) continue;
    if (isPreambleLikeNode(node, graph)) continue;
    candidates.push(node);
  }
  return candidates;
}

// 6. Canonical root filename (`main.tex`, `ms.tex`, `thesis.tex`, `paper.tex`, ...)
const canonicalFilenameRule: RootInferenceRule = ({ graph, hasCycleWarning }) => {
  const canonical = collectValidRootCandidates(graph).filter((n) => {
    const baseName = n.path.slice(n.path.lastIndexOf('/') + 1);
    return n.inDegree === 0 && CANONICAL_ROOT_FILENAME_RE.test(baseName);
  });
  if (canonical.length === 0) return null;
  canonical.sort(
    (a, b) =>
      scoreHeuristicRootCandidate(b.path, b, graph) -
      scoreHeuristicRootCandidate(a.path, a, graph),
  );
  const best = canonical[0]!;
  return makeRes(best.path, best.id || graph.pathToIdMap.get(best.path), 'heuristic', hasCycleWarning);
};

// 7. Sole valid `inDegree === 0` root candidate
const soleRootCandidateRule: RootInferenceRule = ({ graph, hasCycleWarning }) => {
  const topRoots = collectValidRootCandidates(graph).filter((n) => n.inDegree === 0);
  if (topRoots.length === 1) {
    const sole = topRoots[0]!;
    return makeRes(sole.path, sole.id || graph.pathToIdMap.get(sole.path), 'heuristic', hasCycleWarning);
  }
  return null;
};

// 8. Max out-degree / heuristic score & server fallback
const maxOutDegreeFallbackRule: RootInferenceRule = ({ graph, hasCycleWarning }) => {
  let bestCandidate: LatexGraphNodeView | null = null;
  let bestScore = -Infinity;
  for (const [path, node] of graph.nodes) {
    if (path.endsWith('.bib') || node.isSubfile) continue;
    if (!(node.hasDocumentClass || node.hasBeginDocument || (node.inDegree === 0 && node.outDegree > 0))) {
      continue;
    }
    const score = scoreHeuristicRootCandidate(path, node, graph);
    if (score > bestScore) {
      bestScore = score;
      bestCandidate = node;
    }
  }
  if (bestCandidate) {
    return makeRes(
      bestCandidate.path,
      bestCandidate.id || graph.pathToIdMap.get(bestCandidate.path),
      'heuristic',
      hasCycleWarning,
    );
  }
  if (graph.serverRootDocPath) {
    return makeRes(
      graph.serverRootDocPath,
      graph.serverRootFileId || graph.pathToIdMap.get(graph.serverRootDocPath),
      'explicit',
      hasCycleWarning,
    );
  }
  return makeRes('main.tex', graph.pathToIdMap.get('main.tex'), 'fallback', hasCycleWarning);
};

const ROOT_INFERENCE_CHAIN: readonly RootInferenceRule[] = [
  pinnedMainFileRule,
  activeStandaloneRule,
  activeSubfileRule,
  activeIncludedChildAncestorRule,
  projectDefaultMainFileRule,
  canonicalFilenameRule,
  soleRootCandidateRule,
  maxOutDegreeFallbackRule,
];

export function executeRootDocumentInference(params: {
  graph: RootInferenceGraphPort;
  activeFileIdOrPath?: string | null;
  explicitMainFile?: string | null;
  options?: InferRootOptions;
  hasCycleWarning: boolean;
}): RootInferenceResult {
  const { graph, activeFileIdOrPath, explicitMainFile, options = {}, hasCycleWarning } = params;
  const normalizedActive = activeFileIdOrPath ? graph.resolveNormalizedPath(activeFileIdOrPath) : null;
  const activeNode = normalizedActive ? (graph.nodes.get(normalizedActive) ?? null) : null;
  const isBibActive = Boolean(normalizedActive?.endsWith('.bib') || activeFileIdOrPath?.endsWith('.bib'));
  const pinnedMainFileTarget =
    options.explicitPinnedMainFile || (options.pinnedMainFile ? explicitMainFile : null);

  const ctx: RootInferenceContext = {
    graph,
    projectDefaultMainFile: explicitMainFile,
    pinnedMainFileTarget,
    options,
    hasCycleWarning,
    normalizedActive,
    activeNode,
    isBibActive,
  };

  for (const rule of ROOT_INFERENCE_CHAIN) {
    const res = rule(ctx);
    if (res) return res;
  }
  return makeRes('main.tex', graph.pathToIdMap.get('main.tex'), 'fallback', hasCycleWarning);
}
