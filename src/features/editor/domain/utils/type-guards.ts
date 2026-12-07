/**
 * type-guards.ts
 *
 * Pure runtime type guards and unknown-value extractors for the Editor domain.
 * Replaces unsafe `as` narrowing casts with verified runtime checks.
 */

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function asRecord(value: unknown): Record<string, unknown> | null {
  return isRecord(value) ? value : null;
}

export function getStringField(value: unknown, key: string): string | undefined {
  if (!isRecord(value)) return undefined;
  const field = value[key];
  return typeof field === 'string' ? field : undefined;
}

export function getNumberField(value: unknown, key: string): number | undefined {
  if (!isRecord(value)) return undefined;
  const field = value[key];
  return typeof field === 'number' ? field : undefined;
}

export function getBooleanField(value: unknown, key: string): boolean | undefined {
  if (!isRecord(value)) return undefined;
  const field = value[key];
  return typeof field === 'boolean' ? field : undefined;
}

export function getErrorMessage(err: unknown, fallback = ''): string {
  if (err instanceof Error && err.message) return err.message;
  const msg = getStringField(err, 'message');
  return msg && msg.length > 0 ? msg : fallback;
}

export function getErrorStatus(err: unknown): number | undefined {
  return getNumberField(err, 'status') ?? getNumberField(err, 'statusCode');
}

export function getErrorCode(err: unknown): string | undefined {
  return getStringField(err, 'code');
}

export function getErrorName(err: unknown): string | undefined {
  if (err instanceof Error) return err.name;
  return getStringField(err, 'name');
}

export function isAbortError(err: unknown): boolean {
  return getErrorName(err) === 'AbortError';
}

export function toErrorProp(
  err: unknown,
): Error | { message?: string; digest?: string; [key: string]: unknown } | string | null | undefined {
  if (err === undefined || err === null) return err;
  if (err instanceof Error || typeof err === 'string') return err;
  if (isRecord(err)) {
    const message = getStringField(err, 'message');
    const digest = getStringField(err, 'digest');
    return { ...err, message, digest };
  }
  if (typeof err === 'number' || typeof err === 'boolean' || typeof err === 'bigint') {
    return String(err);
  }
  return 'Unknown error';
}
