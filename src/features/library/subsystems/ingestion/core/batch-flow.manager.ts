export interface BatchTask<TInput = unknown, TOutput = unknown> {
  id: string;
  name: string;
  data: TInput;
  execute: (input: TInput, signal: AbortSignal) => Promise<TOutput>;
  retries?: number;
}

export interface BatchFlowOptions {
  concurrency?: number;
  maxRetries?: number;
  retryBaseDelayMs?: number;
  abortSignal?: AbortSignal;
}

export interface BatchFlowProgress<TOutput = unknown> {
  total: number;
  completed: number;
  succeeded: number;
  failed: number;
  percentage: number;
  results: Map<string, TOutput>;
  errors: Map<string, Error>;
}

export type BatchFlowEventListener<TOutput = unknown> = (
  progress: BatchFlowProgress<TOutput>,
) => void;

export class BatchFlowManager<TInput = unknown, TOutput = unknown> {
  private readonly concurrency: number;
  private readonly maxRetries: number;
  private readonly retryBaseDelayMs: number;
  private readonly abortController: AbortController;
  private readonly progressListeners = new Set<BatchFlowEventListener<TOutput>>();
  private readonly externalSignal?: AbortSignal;
  private isRunning = false;
  private isCancelled = false;

  constructor(options: BatchFlowOptions = {}) {
    this.concurrency = Math.max(1, options.concurrency ?? 4);
    this.maxRetries = options.maxRetries ?? 2;
    this.retryBaseDelayMs = options.retryBaseDelayMs ?? 500;
    this.abortController = new AbortController();
    this.externalSignal = options.abortSignal;
    if (this.externalSignal?.aborted) this.cancel();
  }

  onProgress(listener: BatchFlowEventListener<TOutput>): () => void {
    this.progressListeners.add(listener);
    return () => this.progressListeners.delete(listener);
  }

  cancel(): void {
    if (this.isCancelled) return;
    this.isCancelled = true;
    this.abortController.abort();
  }

  async execute(tasks: BatchTask<TInput, TOutput>[]): Promise<BatchFlowProgress<TOutput>> {
    if (this.isRunning) throw new Error('BatchFlowManager is already running an active task flow.');
    this.isRunning = true;
    const onExternalAbort = () => this.cancel();
    if (this.externalSignal) {
      if (this.externalSignal.aborted) this.cancel();
      else this.externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
    const total = tasks.length;
    const results = new Map<string, TOutput>();
    const errors = new Map<string, Error>();
    let completed = 0;
    let succeeded = 0;
    let failed = 0;

    const notify = () => {
      const percentage = total > 0 ? Math.round((completed / total) * 100) : 100;
      const snapshot: BatchFlowProgress<TOutput> = { total, completed, succeeded, failed, percentage, results, errors };
      this.progressListeners.forEach((l) => {
        try {
          l(snapshot);
        } catch (_err) {
          // Ignore listener exceptions during batch progress broadcast
        }
      });
    };

    try {
      if (total === 0) return { total: 0, completed: 0, succeeded: 0, failed: 0, percentage: 100, results, errors };
      const queue = [...tasks];
      const runWorker = async (): Promise<void> => {
        while (queue.length > 0 && !this.isCancelled) {
          const task = queue.shift();
          if (!task) break;
          let attempt = 0;
          const taskMaxRetries = task.retries ?? this.maxRetries;
          let lastError: Error | null = new Error(`Task ${task.id} failed without execution.`);
          while (attempt <= taskMaxRetries && !this.isCancelled) {
            try {
              const res = await task.execute(task.data, this.abortController.signal);
              results.set(task.id, res);
              succeeded++;
              completed++;
              notify();
              lastError = null;
              break;
            } catch (err: unknown) {
              lastError = err instanceof Error ? err : new Error(String(err));
              attempt++;
              if (attempt <= taskMaxRetries && !this.isCancelled) {
                const delay = this.retryBaseDelayMs * Math.pow(2, attempt - 1) + Math.random() * 100;
                await new Promise<void>((resolve) => {
                  if (this.abortController.signal.aborted) { resolve(); return; }
                  const onAbort = () => { clearTimeout(timer); resolve(); };
                  const timer = setTimeout(() => {
                    this.abortController.signal.removeEventListener('abort', onAbort);
                    resolve();
                  }, delay);
                  this.abortController.signal.addEventListener('abort', onAbort, { once: true });
                });
              }
            }
          }
          if (lastError && !this.isCancelled) {
            errors.set(task.id, lastError);
            failed++;
            completed++;
            notify();
          }
        }
      };
      const workerCount = Math.min(this.concurrency, total);
      await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
      return { total, completed, succeeded, failed, percentage: total > 0 ? Math.round((completed / total) * 100) : 100, results, errors };
    } finally {
      this.isRunning = false;
      this.externalSignal?.removeEventListener('abort', onExternalAbort);
    }
  }
}

export function computeAdaptiveUploadConcurrency(
  files: ReadonlyArray<Pick<File, 'size'>>,
): number {
  if (!files || files.length === 0) return 4;
  const totalBytes = files.reduce((sum, f) => sum + Math.max(0, f.size || 0), 0);
  const avgBytes = totalBytes / files.length;
  const targetBytesInFlight = 16 * 1024 * 1024;
  if (avgBytes <= 256 * 1024) {
    return Math.min(10, Math.max(4, files.length));
  }
  if (avgBytes >= 15 * 1024 * 1024) {
    return 2;
  }
  const computed = Math.round(targetBytesInFlight / Math.max(avgBytes, 1));
  return Math.max(2, Math.min(8, computed));
}
