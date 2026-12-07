import { format, isValid, parseISO } from 'date-fns';

export function formatDuration(durationMs: number | null | undefined): string {
  if (durationMs === null || durationMs === undefined || durationMs < 0) return '--';
  const totalSec = Math.floor(durationMs / 1000);
  if (totalSec < 60) return `${totalSec}s`;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins < 60) return `${mins}m ${secs}s`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m`;
}

export function formatMetricValue(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '--';
  if (Math.abs(value) >= 1000) return value.toFixed(1);
  return value.toFixed(4);
}

export function formatMetricDelta(delta: number | null | undefined): string | null {
  if (typeof delta !== 'number' || !Number.isFinite(delta)) return null;
  const sign = delta >= 0 ? '+' : '';
  if (Math.abs(delta) >= 100) return `${sign}${delta.toFixed(1)}`;
  return `${sign}${delta.toFixed(4)}`;
}

export function formatBytes(rawBytes: string | number | null | undefined): string {
  if (rawBytes === null || rawBytes === undefined) return '--';
  const bytes = typeof rawBytes === 'string' ? Number(rawBytes) : rawBytes;
  if (!Number.isFinite(bytes) || bytes < 0) return '--';
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'] as const;
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / 1024 ** exp;
  return `${val >= 10 || exp === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[exp]}`;
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '--';
  const parsed = parseISO(iso);
  const date = isValid(parsed) ? parsed : new Date(iso);
  if (!isValid(date)) return '--';
  return format(date, 'MMM d, yyyy');
}

export function formatClockTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const parsed = parseISO(iso);
  const date = isValid(parsed) ? parsed : new Date(iso);
  if (!isValid(date)) return '';
  return format(date, 'HH:mm:ss');
}
