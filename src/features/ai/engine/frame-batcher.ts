import { AiHttpError } from '../transport/flux';
import { getStoredModelId, markModelUnavailable } from '../transport/preferences';

export interface FrameScheduler {
  request(cb: () => void): number;
  cancel(id: number): void;
}

export interface FrameBatcher {
  schedule(fn: () => void): void;
  flush(): void;
  cancel(): void;
}

const defaultScheduler = (): FrameScheduler => {
  if (
    typeof globalThis.requestAnimationFrame === 'function' &&
    typeof globalThis.cancelAnimationFrame === 'function'
  ) {
    return {
      request: (cb) => globalThis.requestAnimationFrame(() => cb()),
      cancel: (id) => globalThis.cancelAnimationFrame(id),
    };
  }
  return {
    request: (cb) => Number(globalThis.setTimeout(cb, 16)),
    cancel: (id) => globalThis.clearTimeout(id),
  };
};

/**
 * Coalesces high-frequency streaming notifications to at most one UI publish per animation frame.
 * Structural or terminal updates call `flush()` / `cancel()` so they publish immediately without
 * double-notifying on the next frame.
 */
export function createFrameBatcher(scheduler: FrameScheduler = defaultScheduler()): FrameBatcher {
  let pendingId: number | null = null;
  let pendingFn: (() => void) | null = null;

  const cancel = () => {
    if (pendingId !== null) {
      scheduler.cancel(pendingId);
      pendingId = null;
    }
    pendingFn = null;
  };

  const flush = () => {
    if (!pendingFn) return;
    const fn = pendingFn;
    cancel();
    fn();
  };

  const schedule = (fn: () => void) => {
    pendingFn = fn;
    if (pendingId !== null) return;
    pendingId = scheduler.request(() => {
      const current = pendingFn;
      pendingId = null;
      pendingFn = null;
      current?.();
    });
  };

  return { schedule, flush, cancel };
}

/**
 * Normalize transport/HTTP errors into concise, user-actionable stream errors.
 */
export function normalizeStreamError(err: unknown): Error {
  if (
    err instanceof AiHttpError &&
    (err.status === 409 || err.code === 'thread_busy')
  ) {
    return new Error(
      'Another response is already running in this chat. Wait for it to finish and try again.',
    );
  }
  const base = err instanceof Error ? err : new Error(String(err));
  const msg = base.message || '';
  if (/(?:model|模型|指定模型).*(?:unavailable|not available|not found|unsupported|不可用|不存在)/i.test(msg)) {
    const selectedModel = getStoredModelId();
    markModelUnavailable(selectedModel);
    return new Error('Selected AI model is unavailable. Switched to Auto; please retry.');
  }
  if (/\b409\b|thread_busy|already in progress/i.test(msg)) {
    return new Error(
      'Another response is already running in this chat. Wait for it to finish and try again.',
    );
  }
  return base;
}
