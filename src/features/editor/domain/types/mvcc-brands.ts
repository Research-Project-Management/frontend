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

function assertBrand<T, B extends string>(_value: T, _brand: B): asserts _value is Brand<T, B> {}

export function asServerRev(rev: number): ServerRev {
  assertBrand(rev, 'ServerRev');
  return rev;
}

export function asContentVersion(version: number): ContentVersion {
  assertBrand(version, 'ContentVersion');
  return version;
}

export function asWorkspaceEpoch(epoch: number): WorkspaceEpoch {
  assertBrand(epoch, 'WorkspaceEpoch');
  return epoch;
}

export function asCompileRunId(runId: number): CompileRunId {
  assertBrand(runId, 'CompileRunId');
  return runId;
}

export function asFileId(id: string): FileId {
  assertBrand(id, 'FileId');
  return id;
}

export function asDocId(id: string): DocId {
  assertBrand(id, 'DocId');
  return id;
}

export function asProjectId(id: string): ProjectId {
  assertBrand(id, 'ProjectId');
  return id;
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
