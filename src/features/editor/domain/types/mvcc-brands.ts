/**
 * mvcc-brands.ts
 *
 * Nominal (branded) types for MVCC identifiers and monotonic counters in the
 * Editor domain. Prevents accidental interchange of server revisions, local
 * content versions, workspace epochs, compile run IDs, and document IDs.
 */

declare const BRAND_SYMBOL: unique symbol;

export type Brand<T, B extends string> = T & { readonly [BRAND_SYMBOL]: B };

export type ServerRev = Brand<number, 'ServerRev'>;
export type ContentVersion = Brand<number, 'ContentVersion'>;
export type WorkspaceEpoch = Brand<number, 'WorkspaceEpoch'>;
export type CompileRunId = Brand<number, 'CompileRunId'>;
export type FileId = Brand<string, 'FileId'>;
export type DocId = Brand<string, 'DocId'>;
export type ProjectId = Brand<string, 'ProjectId'>;

export function asServerRev(rev: number): ServerRev {
  return rev as ServerRev;
}

export function asContentVersion(version: number): ContentVersion {
  return version as ContentVersion;
}

export function asWorkspaceEpoch(epoch: number): WorkspaceEpoch {
  return epoch as WorkspaceEpoch;
}

export function asCompileRunId(runId: number): CompileRunId {
  return runId as CompileRunId;
}

export function asFileId(id: string): FileId {
  return id as FileId;
}

export function asDocId(id: string): DocId {
  return id as DocId;
}

export function asProjectId(id: string): ProjectId {
  return id as ProjectId;
}

/**
 * Resolves the canonical server OCC revision from records that may carry
 * either `rev` (preferred) or legacy `version`.
 */
export function resolveCanonicalServerRev(
  record: { rev?: number | null; version?: number | null } | null | undefined,
): ServerRev | undefined {
  if (!record) return undefined;
  if (typeof record.rev === 'number') return asServerRev(record.rev);
  if (typeof record.version === 'number') return asServerRev(record.version);
  return undefined;
}
