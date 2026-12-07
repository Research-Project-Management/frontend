/**
 * Pure runtime type guards and unknown-value extractors for the Library feature.
 * Zero framework/UI imports so every layer (`domain/`, `sdk/`, `core/`, `subsystems/`, `ui/`) can import it.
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
  return typeof field === 'number' && Number.isFinite(field) ? field : undefined;
}

export function getBooleanField(value: unknown, key: string): boolean | undefined {
  if (!isRecord(value)) return undefined;
  const field = value[key];
  return typeof field === 'boolean' ? field : undefined;
}

export function getArrayField(value: unknown, key: string): unknown[] | undefined {
  if (!isRecord(value)) return undefined;
  const field = value[key];
  return Array.isArray(field) ? field : undefined;
}

export function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

export function toSafeString(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value);
  }
  return fallback;
}

export function getErrorMessage(err: unknown, fallback = ''): string {
  if (err instanceof Error && err.message) return err.message;
  const msg = getStringField(err, 'message');
  if (msg && msg.length > 0) return msg;
  if (typeof err === 'string' && err.length > 0) return err;
  return fallback;
}

export function getErrorStatus(err: unknown): number | undefined {
  return getNumberField(err, 'status') ?? getNumberField(err, 'statusCode');
}

export function getErrorCode(err: unknown): string | undefined {
  return getStringField(err, 'code');
}

export function getRecordField(value: unknown, key: string): Record<string, unknown> | undefined {
  if (!isRecord(value)) return undefined;
  const field = value[key];
  return isRecord(field) ? field : undefined;
}

export function isItemProcessing(item: unknown): boolean {
  return getBooleanField(item, '_isProcessing') === true;
}

export function getItemProcessingStatus(item: unknown): string | undefined {
  return getStringField(item, '_processingStatus');
}

export function getItemProcessingError(item: unknown): string | undefined {
  return getStringField(item, '_processingError');
}

export function isAsciiString(input: string): boolean {
  for (let i = 0; i < input.length; i++) {
    if (input.charCodeAt(i) > 0x7f) return false;
  }
  return true;
}

export function replacePdfControlCharsWithSpace(input: string): string {
  let out = '';
  let changed = false;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if ((code >= 0x00 && code <= 0x08) || code === 0x0b || code === 0x0c || (code >= 0x0e && code <= 0x1f)) {
      out += ' ';
      changed = true;
    } else {
      out += input[i];
    }
  }
  return changed ? out : input;
}
