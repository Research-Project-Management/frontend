const CHUNK_RELOAD_WINDOW_MS = 15_000;

export function isChunkLoadFailure(error: Error | null | undefined): boolean {
  const msg = error?.message ?? '';
  return (
    error?.name === 'ChunkLoadError' ||
    /Loading chunk [\S]+ failed/i.test(msg) ||
    /Failed to fetch dynamically imported module/i.test(msg)
  );
}

function readReloadTimestamp(key: string): number {
  try {
    return Number(window.sessionStorage.getItem(key) ?? '0');
  } catch (_err) {
    // sessionStorage unavailable in restricted browsing contexts
    return 0;
  }
}

function writeReloadTimestamp(key: string, now: number): boolean {
  try {
    window.sessionStorage.setItem(key, String(now));
    return true;
  } catch (_err) {
    // sessionStorage unavailable in restricted browsing contexts
    return false;
  }
}

/**
 * Performs a guarded single reload when a transient Next.js / Webpack / Turbopack
 * chunk load failure occurs (e.g. dev HMR invalidation or mid-deploy asset rollover),
 * preventing infinite reload loops via a 15s sessionStorage cooldown per pathname.
 */
export function attemptChunkLoadRecovery(error: Error | null | undefined): void {
  if (typeof window === 'undefined' || !isChunkLoadFailure(error)) return;
  const key = `flux:chunk-reload:${window.location.pathname}`;
  const lastAttempt = readReloadTimestamp(key);
  const now = Date.now();
  if (!Number.isFinite(lastAttempt) || now - lastAttempt > CHUNK_RELOAD_WINDOW_MS) {
    if (writeReloadTimestamp(key, now)) {
      window.location.reload();
    }
  }
}
