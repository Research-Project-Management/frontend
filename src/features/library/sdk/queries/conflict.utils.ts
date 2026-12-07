import { getErrorMessage } from '@/shared/lib/utils';

interface HttpLikeError {
  status?: number;
  statusCode?: number;
  code?: string;
  response?: {
    status?: number;
    data?: {
      code?: string;
      statusCode?: number;
    };
  };
}

const NON_VERSION_CONFLICT_CODES = new Set([
  'UNIQUE_CONSTRAINT_VIOLATION',
  'LIBRARY_INVALID_STATE_TRANSITION',
  'DUPLICATE_ENTRY',
  'ALREADY_EXISTS',
]);

/**
 * Unified MVCC version conflict detector across all Library mutations.
 * Matches HTTP 409 Conflict (unless carrying an explicit non-version domain code),
 * legacy 412 Precondition Failed, or VERSION_MISMATCH code.
 */
export function isVersionConflictError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }
  const httpErr = err as HttpLikeError;
  const code = httpErr.code ?? httpErr.response?.data?.code;
  if (code === 'VERSION_MISMATCH') {
    return true;
  }
  if (typeof code === 'string' && NON_VERSION_CONFLICT_CODES.has(code)) {
    return false;
  }
  const status =
    httpErr.status ??
    httpErr.statusCode ??
    httpErr.response?.status ??
    httpErr.response?.data?.statusCode;
  if (status === 412) {
    return true;
  }
  if (status === 409) {
    const msg = getErrorMessage(err).toLowerCase();
    if (
      msg.includes('unique constraint') ||
      msg.includes('invalid state transition') ||
      msg.includes('already exists')
    ) {
      return false;
    }
    return true;
  }
  const msg = getErrorMessage(err).toLowerCase();
  return msg.includes('version mismatch') || msg.includes('version conflict');
}
