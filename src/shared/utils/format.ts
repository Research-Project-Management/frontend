/**
 * shared/utils/format.ts
 * Pure formatting utilities - no side effects, fully tree-shakeable.
 */

import { STORAGE_KEYS, safeGetStorage } from '@/config/storage-keys';

// ─── Date ─────────────────────────────────────────────────────────────────────

export const DEFAULT_TIMEZONE = 'Asia/Ho_Chi_Minh';
export const TIMEZONE_STORAGE_KEY = STORAGE_KEYS.TIMEZONE;

export function getPreferredTimezone(): string {
  const stored = safeGetStorage(TIMEZONE_STORAGE_KEY);
  if (stored && stored.trim().length > 0 && stored !== 'auto') {
    return stored;
  }
  return DEFAULT_TIMEZONE;
}

/**
 * Format a date to a human-readable string.
 * @example formatDate('2026-01-07') → "Jan 7, 2026"
 */
export const formatDate = (
  date: string | Date | null | undefined,
  options: Intl.DateTimeFormatOptions = {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  },
  locale = 'en-US',
): string => {
  if (!date) return '-';
  const d = typeof date === 'string' ? new Date(date) : date;
  if (isNaN(d.getTime())) return '-';
  return new Intl.DateTimeFormat(locale, {
    timeZone: getPreferredTimezone(),
    ...options,
  }).format(d);
};

/**
 * Format a date relative to now.
 * @example formatRelativeTime(new Date(Date.now() - 3600000)) → "1 hour ago"
 */
export const formatRelativeTime = (
  date: string | Date | null | undefined,
  locale = 'en-US',
): string => {
  if (!date) return '-';
  const d = typeof date === 'string' ? new Date(date) : date;
  if (isNaN(d.getTime())) return '-';

  const diffMs = Date.now() - d.getTime();
  const diffSec = Math.floor(diffMs / 1000);

  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });

  if (Math.abs(diffSec) < 60) return rtf.format(-diffSec, 'second');
  if (Math.abs(diffSec) < 3600) return rtf.format(-Math.floor(diffSec / 60), 'minute');
  if (Math.abs(diffSec) < 86400) return rtf.format(-Math.floor(diffSec / 3600), 'hour');
  if (Math.abs(diffSec) < 2592000) return rtf.format(-Math.floor(diffSec / 86400), 'day');
  if (Math.abs(diffSec) < 31536000) return rtf.format(-Math.floor(diffSec / 2592000), 'month');
  return rtf.format(-Math.floor(diffSec / 31536000), 'year');
};

// ─── File Size ────────────────────────────────────────────────────────────────

/**
 * Format bytes into a human-readable size string.
 * @example formatBytes(1536) → "1.5 KB"
 */
export const formatBytes = (bytes: number, decimals = 1): string => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(decimals))} ${units[i]}`;
};

// ─── Encoding & Text Normalization ──────────────────────────────────────────

/**
 * Detects and repairs UTF-8 mojibake (e.g. "Táº¥n ThÃ nh" → "Tấn Thành")
 * caused by UTF-8 bytes being mistakenly interpreted as Windows-1252 / Latin-1.
 */
export const fixMojibake = (str?: string | null): string => {
  if (!str || typeof str !== 'string') return '';
  if (!/[\u00C0-\u00FF][\u0080-\u00FF]/.test(str)) return str;
  try {
    const bytes = Uint8Array.from(str, (c) => c.charCodeAt(0) & 0xff);
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return decoded;
  } catch (_err) {
    // Fallback to original string when UTF-8 decoding fails
    return str;
  }
};

// ─── User Initials ────────────────────────────────────────────────────────────

export const getInitials = (name?: string | null, max = 2): string => {
  const clean = fixMojibake(name);
  if (!clean) return 'U';
  return (
    clean
      .split(' ')
      .filter(Boolean)
      .slice(0, max)
      .map((n) => n[0]?.toUpperCase() ?? '')
      .join('') || 'U'
  );
};

/**
 * Format a Date or date string into a calendar YYYY-MM-DD key in local time.
 * Preserves bare YYYY-MM-DD strings without UTC shifting.
 */
export function formatLocalDateKey(
  value: Date | string | null | undefined,
): string {
  if (!value) return '';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  }
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parse a YYYY-MM-DD key or ISO string into a local midnight Date.
 */
export function parseLocalDateKey(value?: string | null): Date | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    return new Date(year, month, day);
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

/**
 * Reject dangerous URI schemes (javascript:, data:, vbscript:) before rendering links.
 */
export function sanitizeExternalHref(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) {
    return trimmed.startsWith('//') ? null : trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'http:' ||
      parsed.protocol === 'https:' ||
      parsed.protocol === 'mailto:'
    ) {
      return parsed.toString();
    }
    return null;
  } catch (_err) {
    // Reject malformed URLs or unsupported schemes safely
    return null;
  }
}

