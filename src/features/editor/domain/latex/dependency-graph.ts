/**
 * dependency-graph.ts — LaTeX Include Dependency Graph & Inverted-Index DAG Resolver (Domain Layer).
 */

import {
  isEscapedAt, maskLatexRegionsPreservingLayout, scanLatexRegions, stripLineComment, type LatexLexMode,
} from './latex-scanner';
import {
  cleanRawLatexSlashes, executeRootDocumentInference, isPreambleLikeNode, matchesPathAtSegmentBoundary,
  normalizeLatexPath, resolveRelativeLatexPath, type InferRootOptions, type RootInferredBy, type RootInferenceResult,
} from './root-document-inference';

export { matchesPathAtSegmentBoundary, normalizeLatexPath, resolveRelativeLatexPath };
export type { InferRootOptions, RootInferredBy };

export interface LatexDependencyNode {
  id: string; path: string; title: string;
  hasDocumentClass: boolean; hasBeginDocument?: boolean;
  isSubfile: boolean; subfileParentPath: string | null;
  includes: string[]; inDegree: number; outDegree: number;
}

export interface DependencyGraphAnalysis {
  nodes: Map<string, LatexDependencyNode>;
  cycles: string[][];
  hasCycle: boolean;
  rootCandidates: string[];
}

const DOC_CLASS_RE = /\\documentclass\s*(?:\[([^\]]*)\])?\s*\{([^}]+)\}/;
const BEGIN_DOC_RE = /\\begin\s*\{document\}/;
const BRACED_INCLUDE_RE = /\\(?:input|include|subfile)\s*\{([^}]+)\}/g;
const BRACELESS_INPUT_RE = /\\input(?![a-zA-Z@])[ \t]*(?:\r?\n[ \t]*)?([^\s%\\{}]+)/g;
const IMPORT_DIRECTIVE_RE = /\\(?:sub)?import\s*\{([^}]+)\}\s*\{([^}]+)\}/g;
const MINTED_DIRECTIVE_RE = /\\inputminted\s*(?:\[[^\]]*\])?\s*\{[^}]+\}\s*\{([^}]+)\}/g;
const BIB_DIRECTIVE_RE = /\\(?:bibliography(?!style)[a-zA-Z]*|addbibresource)\s*(?:\[[^\]]*\])?\s*\{([^}]+)\}/g;
const INCLUDE_PDF_RE = /\\includepdf\s*(?:\[[^\]]*\])?\s*\{([^}]+)\}/g;
const DIRECTIVE_MASK_MODES: ReadonlySet<LatexLexMode> = new Set(['comment', 'verbatim']);

export function stripLatexComments(source: string): string {
  if (!source || !source.includes('%')) return source || '';
  return source.split('\n').map(stripLineComment).join('\n');
}

function scanUnescapedMatches(source: string, re: RegExp, onMatch: (m: RegExpExecArray) => void): void {
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    if (!isEscapedAt(source, m.index)) onMatch(m);
  }
}

export type ParsedLatexDirectives = {
  readonly hasDocumentClass: boolean;
  readonly hasBeginDocument: boolean;
  readonly isSubfile: boolean;
  readonly subfileParentPath: string | null;
  readonly includedFiles: string[];
  readonly includeGroups: string[][];
};

const MAX_DIRECTIVES_CACHE_ENTRIES = 2000;
const directivesParseCache = new Map<
  string,
  { readonly length: number; readonly hash: number; readonly parsed: ParsedLatexDirectives }
>();

function hashLatexSource32(source: string): number {
  let h = 2166136261;
  for (let i = 0; i < source.length; i++) {
    h ^= source.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function parseLatexDirectives(content: string, currentFilePath?: string): ParsedLatexDirectives {
  const normCurrent = currentFilePath ? normalizeLatexPath(currentFilePath) : '';
  const contentHash = hashLatexSource32(content || '');
  const cacheKey = `${normCurrent}|${(content || '').length}:${contentHash}`;
  const cached = directivesParseCache.get(cacheKey);
  if (cached && cached.length === (content || '').length && cached.hash === contentHash) {
    directivesParseCache.delete(cacheKey);
    directivesParseCache.set(cacheKey, cached);
    return cached.parsed;
  }

  const cleanSource = content
    ? maskLatexRegionsPreservingLayout(content, DIRECTIVE_MASK_MODES, scanLatexRegions(content))
    : '';
  const lastSlash = normCurrent.lastIndexOf('/');
  const baseDir = lastSlash >= 0 ? normCurrent.slice(0, lastSlash) : '';

  const docClassMatch = cleanSource.match(DOC_CLASS_RE);
  const hasDocumentClass = Boolean(docClassMatch);
  const opt = docClassMatch?.[1]?.trim() || '';
  const cls = docClassMatch?.[2]?.trim() || '';
  const isSubfile = hasDocumentClass && cls === 'subfiles' && Boolean(opt);
  const subfileParentPath = isSubfile ? resolveRelativeLatexPath(baseDir, opt) : null;
  const hasBeginDocument = BEGIN_DOC_RE.test(cleanSource);

  const includedFilesSet = new Set<string>();
  const includeGroups: string[][] = [];

  const registerTarget = (rawTarget: string, ext = '.tex') => {
    if (!rawTarget) return;
    const group: string[] = [];
    const rootPath = normalizeLatexPath(rawTarget, ext);
    if (rootPath) group.push(rootPath);
    if (baseDir) {
      const relPath = resolveRelativeLatexPath(baseDir, rawTarget, ext);
      if (relPath && relPath !== rootPath) group.push(relPath);
    }
    if (group.length > 0) {
      for (const p of group) includedFilesSet.add(p);
      includeGroups.push(group);
    }
  };
  const registerExact = (path: string) => {
    if (path) {
      includedFilesSet.add(path);
      includeGroups.push([path]);
    }
  };

  scanUnescapedMatches(cleanSource, BRACED_INCLUDE_RE, (m) => m[1]?.trim() && registerTarget(m[1].trim()));
  scanUnescapedMatches(cleanSource, BRACELESS_INPUT_RE, (m) => m[1]?.trim() && registerTarget(m[1].trim()));
  scanUnescapedMatches(cleanSource, IMPORT_DIRECTIVE_RE, (m) => {
    const dir = m[1]?.trim() || '';
    const file = m[2]?.trim() || '';
    if (file) registerExact(resolveRelativeLatexPath(baseDir, dir ? `${dir.replace(/\/+$/, '')}/${file}` : file));
  });
  scanUnescapedMatches(cleanSource, MINTED_DIRECTIVE_RE, (m) => {
    if (m[1]?.trim()) registerExact(resolveRelativeLatexPath(baseDir, m[1].trim()));
  });
  scanUnescapedMatches(cleanSource, BIB_DIRECTIVE_RE, (m) => {
    for (const entry of (m[1] || '').split(',').map((s) => s.trim()).filter(Boolean)) {
      registerTarget(entry.endsWith('.bib') ? entry : `${entry}.bib`, '.bib');
    }
  });
  scanUnescapedMatches(cleanSource, INCLUDE_PDF_RE, (m) => {
    const raw = m[1]?.trim();
    if (raw) registerTarget(raw.endsWith('.pdf') ? raw : `${raw}.pdf`, '.pdf');
  });

  const parsed: ParsedLatexDirectives = {
    hasDocumentClass,
    hasBeginDocument,
    isSubfile,
    subfileParentPath,
    includedFiles: Array.from(includedFilesSet),
    includeGroups,
  };
  if (directivesParseCache.size >= MAX_DIRECTIVES_CACHE_ENTRIES) {
    const oldest = directivesParseCache.keys().next().value;
    if (oldest !== undefined) directivesParseCache.delete(oldest);
  }
  directivesParseCache.set(cacheKey, { length: (content || '').length, hash: contentHash, parsed });
  return parsed;
}

function extractPathBasename(path: string): string {
  const slashIdx = path.lastIndexOf('/');
  return slashIdx >= 0 ? path.slice(slashIdx + 1) : path;
}

export class LatexDependencyGraph {
  private nodes = new Map<string, LatexDependencyNode>();
  private forwardEdges = new Map<string, Set<string>>();
  private reverseEdges = new Map<string, Set<string>>();
  private pathToIdMap = new Map<string, string>();
  private idToPathMap = new Map<string, string>();
  private includeGroups = new Map<string, string[][]>();
  private candidateTargetToSources = new Map<string, Set<string>>();
  private basenameToPaths = new Map<string, Set<string>>();
  private batchDepth = 0;
  private pendingBatchPaths = new Set<string>();
  private pendingDependentCheckPaths = new Set<string>();
  private serverRootDocPath: string | null = null;
  private serverRootFileId: string | null = null;

  public setServerRootDoc(rootDocPath: string | null, rootFileId?: string | null): void {
    this.serverRootDocPath = rootDocPath ? normalizeLatexPath(rootDocPath) : null;
    this.serverRootFileId = rootFileId ?? null;
  }

  public getServerRootDoc(): { rootDocPath: string | null; rootFileId: string | null } {
    return { rootDocPath: this.serverRootDocPath, rootFileId: this.serverRootFileId };
  }

  public clear(): void {
    this.nodes.clear(); this.forwardEdges.clear(); this.reverseEdges.clear();
    this.pathToIdMap.clear(); this.idToPathMap.clear(); this.includeGroups.clear();
    this.candidateTargetToSources.clear(); this.basenameToPaths.clear();
    this.pendingBatchPaths.clear(); this.pendingDependentCheckPaths.clear();
    this.serverRootDocPath = null; this.serverRootFileId = null;
  }

  /** Unit-of-Work batching: registers nodes in Pass 1 and links edges once in Pass 2 (`O(F + E)`). */
  public withBatchUpdate<T>(fn: () => T): T {
    this.batchDepth++;
    try {
      return fn();
    } finally {
      if (--this.batchDepth === 0) this.flushPendingBatchLinks();
    }
  }

  private flushPendingBatchLinks(): void {
    if (this.pendingBatchPaths.size === 0 && this.pendingDependentCheckPaths.size === 0) return;
    const toRelink = new Set<string>(this.pendingBatchPaths);
    for (const depPath of this.pendingDependentCheckPaths) {
      for (const src of this.candidateTargetToSources.get(depPath) || []) {
        if (src !== depPath && this.nodes.has(src)) toRelink.add(src);
      }
    }
    this.pendingBatchPaths.clear();
    this.pendingDependentCheckPaths.clear();
    for (const src of toRelink) this.relinkNode(src);
  }

  private indexBasename(normalizedPath: string, add: boolean): void {
    const base = extractPathBasename(normalizedPath);
    if (!base) return;
    if (add) {
      let set = this.basenameToPaths.get(base);
      if (!set) { set = new Set(); this.basenameToPaths.set(base, set); }
      set.add(normalizedPath);
    } else {
      const set = this.basenameToPaths.get(base);
      if (set) {
        set.delete(normalizedPath);
        if (set.size === 0) this.basenameToPaths.delete(base);
      }
    }
  }

  private setIncludeGroupsForSource(sourcePath: string, nextGroups: string[][] | null): void {
    for (const group of this.includeGroups.get(sourcePath) || []) {
      for (const candidate of group) {
        const sources = this.candidateTargetToSources.get(candidate);
        if (sources) {
          sources.delete(sourcePath);
          if (sources.size === 0) this.candidateTargetToSources.delete(candidate);
        }
      }
    }
    if (!nextGroups) {
      this.includeGroups.delete(sourcePath);
      return;
    }
    this.includeGroups.set(sourcePath, nextGroups);
    for (const group of nextGroups) {
      for (const candidate of group) {
        let sources = this.candidateTargetToSources.get(candidate);
        if (!sources) { sources = new Set(); this.candidateTargetToSources.set(candidate, sources); }
        sources.add(sourcePath);
      }
    }
  }

  private relinkNode(sourcePath: string): void {
    for (const target of this.forwardEdges.get(sourcePath) || []) {
      const rev = this.reverseEdges.get(target);
      if (rev) {
        rev.delete(sourcePath);
        if (rev.size === 0) this.reverseEdges.delete(target);
      }
      const targetNode = this.nodes.get(target);
      if (targetNode) targetNode.inDegree = this.reverseEdges.get(target)?.size ?? 0;
    }

    const node = this.nodes.get(sourcePath);
    const groups = this.includeGroups.get(sourcePath);
    if (!node || !groups) {
      this.forwardEdges.delete(sourcePath);
      return;
    }

    const newTargets = new Set<string>();
    for (const group of groups) {
      if (group.length > 0) newTargets.add(group.find((c) => this.nodes.has(c)) ?? group[0]!);
    }
    this.forwardEdges.set(sourcePath, newTargets);
    node.includes = Array.from(newTargets);
    node.outDegree = newTargets.size;

    for (const target of newTargets) {
      let rev = this.reverseEdges.get(target);
      if (!rev) {
        rev = new Set();
        this.reverseEdges.set(target, rev);
      }
      rev.add(sourcePath);
      const targetNode = this.nodes.get(target);
      if (targetNode) targetNode.inDegree = rev.size;
    }
  }

  private relinkDependentsOf(path: string): void {
    const sources = this.candidateTargetToSources.get(path);
    if (!sources || sources.size === 0) return;
    for (const source of sources) {
      if (source !== path) this.relinkNode(source);
    }
  }

  public updateFileNode(fileId: string, filePath: string, content: string): void {
    const normalizedPath = normalizeLatexPath(filePath || fileId);
    this.pathToIdMap.set(normalizedPath, fileId);
    this.idToPathMap.set(fileId, normalizedPath);
    const isNew = !this.nodes.has(normalizedPath);
    if (isNew) this.indexBasename(normalizedPath, true);
    const parsed = parseLatexDirectives(content, filePath || normalizedPath);

    this.nodes.set(normalizedPath, {
      id: fileId,
      path: normalizedPath,
      title: filePath,
      hasDocumentClass: parsed.hasDocumentClass,
      hasBeginDocument: parsed.hasBeginDocument,
      isSubfile: parsed.isSubfile,
      subfileParentPath: parsed.subfileParentPath,
      includes: [],
      inDegree: this.reverseEdges.get(normalizedPath)?.size ?? 0,
      outDegree: 0,
    });
    this.setIncludeGroupsForSource(normalizedPath, parsed.includeGroups);

    if (this.batchDepth > 0) {
      this.pendingBatchPaths.add(normalizedPath);
      if (isNew) this.pendingDependentCheckPaths.add(normalizedPath);
      return;
    }

    this.relinkNode(normalizedPath);
    if (isNew) this.relinkDependentsOf(normalizedPath);
  }

  public parseAndRegister(filePath: string, content: string, fileId?: string): void {
    const normalized = normalizeLatexPath(filePath);
    this.updateFileNode(fileId || this.pathToIdMap.get(normalized) || filePath, filePath, content);
  }

  public removeFileNode(fileIdOrPath: string): void {
    const normalized = this.resolveNormalizedPath(fileIdOrPath) || normalizeLatexPath(fileIdOrPath);
    const fileId = this.pathToIdMap.get(normalized) || fileIdOrPath;
    this.setIncludeGroupsForSource(normalized, null);
    this.relinkNode(normalized);
    this.nodes.delete(normalized);
    this.indexBasename(normalized, false);
    this.pathToIdMap.delete(normalized);
    if (fileId) this.idToPathMap.delete(fileId);
    this.pendingBatchPaths.delete(normalized);

    if (this.batchDepth > 0) {
      this.pendingDependentCheckPaths.add(normalized);
      return;
    }
    this.relinkDependentsOf(normalized);
  }

  public getNode(fileIdOrPath: string): LatexDependencyNode | undefined {
    this.flushPendingBatchLinks();
    const normalized = this.resolveNormalizedPath(fileIdOrPath);
    return normalized ? this.nodes.get(normalized) : undefined;
  }

  public buildFromProjectFiles(
    files: Array<{ id: string; title: string; path?: string; content?: string }>,
  ): DependencyGraphAnalysis {
    this.clear();
    this.withBatchUpdate(() => {
      for (const f of files) {
        const path = f.path || f.title || f.id;
        if (path.endsWith('.tex') || path.endsWith('.bib') || !path.includes('.')) {
          this.updateFileNode(f.id, path, f.content || '');
        }
      }
    });
    return this.analyze();
  }

  public detectCycles(): string[][] {
    this.flushPendingBatchLinks();
    const visited = new Map<string, number>();
    const cycles: string[][] = [];
    const dfs = (node: string, stack: string[]) => {
      visited.set(node, 1);
      stack.push(node);
      for (const neighbor of this.forwardEdges.get(node) || []) {
        const state = visited.get(neighbor) ?? 0;
        if (state === 1) {
          const idx = stack.indexOf(neighbor);
          if (idx >= 0) cycles.push(stack.slice(idx).concat(neighbor));
        } else if (state === 0) dfs(neighbor, stack);
      }
      stack.pop();
      visited.set(node, 2);
    };
    for (const nodeKey of this.nodes.keys()) {
      if ((visited.get(nodeKey) ?? 0) === 0) dfs(nodeKey, []);
    }
    return cycles;
  }

  public getAffectedAncestors(fileIdOrPath: string): Set<string> {
    this.flushPendingBatchLinks();
    const startNode = this.resolveNormalizedPath(fileIdOrPath);
    const affected = new Set<string>();
    if (!startNode) return affected;
    const queue = [startNode];
    let head = 0;
    const visited = new Set<string>([startNode]);
    while (head < queue.length) {
      const current = queue[head++]!;
      for (const p of this.reverseEdges.get(current) || []) {
        if (!visited.has(p)) {
          visited.add(p);
          affected.add(p);
          queue.push(p);
        }
      }
    }
    return affected;
  }

  public getReachableDescendants(fileIdOrPath: string): Set<string> {
    this.flushPendingBatchLinks();
    const startNode = this.resolveNormalizedPath(fileIdOrPath) || normalizeLatexPath(fileIdOrPath);
    const reachable = new Set<string>();
    if (!startNode) return reachable;
    reachable.add(startNode);
    const queue = [startNode];
    let head = 0;
    while (head < queue.length) {
      const current = queue[head++]!;
      for (const child of this.forwardEdges.get(current) || []) {
        if (!reachable.has(child)) {
          reachable.add(child);
          queue.push(child);
        }
      }
    }
    return reachable;
  }

  public resolveSubfileParent(node: LatexDependencyNode): LatexDependencyNode | null {
    this.flushPendingBatchLinks();
    let current = node;
    let result: LatexDependencyNode | null = null;
    const seen = new Set<string>([node.path]);
    while (current.isSubfile && current.subfileParentPath) {
      const parentPath = this.resolveNormalizedPath(current.subfileParentPath);
      const parent = parentPath && !seen.has(parentPath) ? this.nodes.get(parentPath) : undefined;
      if (!parentPath || !parent) break;
      seen.add(parentPath);
      result = parent;
      current = parent;
    }
    return result;
  }

  public inferRootDocument(
    activeFileIdOrPath?: string | null,
    explicitMainFile?: string | null,
    options: InferRootOptions = {},
  ): RootInferenceResult {
    this.flushPendingBatchLinks();
    return executeRootDocumentInference({
      graph: {
        nodes: this.nodes, forwardEdges: this.forwardEdges, reverseEdges: this.reverseEdges,
        pathToIdMap: this.pathToIdMap, serverRootDocPath: this.serverRootDocPath, serverRootFileId: this.serverRootFileId,
        resolveNormalizedPath: (id) => this.resolveNormalizedPath(id),
        getAffectedAncestors: (id) => this.getAffectedAncestors(id),
        resolveSubfileParent: (n) => this.resolveSubfileParent(n as LatexDependencyNode),
      },
      activeFileIdOrPath, explicitMainFile, options, hasCycleWarning: this.detectCycles().length > 0,
    });
  }

  public analyze(): DependencyGraphAnalysis {
    this.flushPendingBatchLinks();
    const cycles = this.detectCycles();
    const rootCandidates: string[] = [];
    for (const [path, node] of this.nodes) {
      if ((node.hasDocumentClass || node.hasBeginDocument) && !node.isSubfile && node.inDegree === 0 && !isPreambleLikeNode(node, { nodes: this.nodes, reverseEdges: this.reverseEdges })) {
        rootCandidates.push(path);
      }
    }
    return { nodes: new Map(this.nodes), cycles, hasCycle: cycles.length > 0, rootCandidates };
  }

  public resolveNormalizedPath(idOrPath: string): string | null {
    if (!idOrPath) return null;
    if (this.nodes.has(idOrPath)) return idOrPath;
    const byId = this.idToPathMap.get(idOrPath);
    if (byId !== undefined) return byId;

    const normalized = normalizeLatexPath(idOrPath);
    if (this.nodes.has(normalized)) return normalized;

    let bestMatch: string | null = null;
    const visitBasenameBucket = (base: string) => {
      if (!base) return;
      const bucket = this.basenameToPaths.get(base);
      if (!bucket) return;
      for (const path of bucket) {
        if (
          matchesPathAtSegmentBoundary(path, normalized) ||
          matchesPathAtSegmentBoundary(path, idOrPath)
        ) {
          if (!bestMatch || path.length > bestMatch.length) bestMatch = path;
        }
      }
    };

    const normBase = extractPathBasename(normalized);
    const rawBase = extractPathBasename(cleanRawLatexSlashes(idOrPath));
    visitBasenameBucket(normBase);
    if (rawBase && rawBase !== normBase) {
      visitBasenameBucket(rawBase);
    }
    return bestMatch;
  }
}

export const latexDependencyGraph = new LatexDependencyGraph();
