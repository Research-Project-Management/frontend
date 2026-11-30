/**
 * outbox-batcher.ts
 *
 * Deep Module for Yjs Update Outbox Coalescing, Exponential Backoff Retry,
 * and Non-Retryable RBAC Halt.
 */

import * as Y from 'yjs';
import { assertNever } from '@/features/editor/domain/permissions/editing-capability.policy';
import { encodeMergedYjsUpdates } from './awareness-sync';
import { classifySyncAck, type SyncUpdateAckResponse } from './sync-session.machine';

export function computeBackoffDelayMs(attempt: number): { delayMs: number; nextAttempt: number } {
  return {
    delayMs: Math.min(10_000, 500 * Math.pow(2, attempt)),
    nextAttempt: Math.min(attempt + 1, 6),
  };
}

export interface OutboxBatcherPort {
  readonly canFlush: () => boolean;
  readonly isDisposed?: () => boolean;
  readonly emitBatch: (
    encodedPayload: Uint8Array,
    onAck: (res?: SyncUpdateAckResponse) => void,
  ) => void;
  readonly onBatchSucceeded?: () => void;
  readonly onOutboxDrained?: () => void;
  readonly onPermanentAuthRejection?: (
    code: string | null,
    raw?: SyncUpdateAckResponse,
  ) => void;
  readonly onSizeLimitRejection?: (
    error: string,
    raw?: SyncUpdateAckResponse,
  ) => void;
  readonly onTransientFailure?: (error?: string) => void;
  readonly coalesceMs?: number;
}

export class OutboxBatcher {
  private pendingUpdates: Uint8Array[] = [];
  private batchTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryAttempt = 0;
  private halted = false;
  private disposed = false;
  private readonly port: OutboxBatcherPort;
  private readonly coalesceMs: number;

  constructor(port: OutboxBatcherPort) {
    this.port = port;
    this.coalesceMs = port.coalesceMs ?? 20;
  }

  public get pendingCount(): number {
    return this.pendingUpdates.length;
  }

  public get isHalted(): boolean {
    return this.halted;
  }

  private isInactive(): boolean {
    return this.disposed || Boolean(this.port.isDisposed?.());
  }

  private clearTimers(): void {
    if (this.batchTimer) {
      clearTimeout(this.batchTimer);
      this.batchTimer = null;
    }
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  public enqueue(update: Uint8Array): boolean {
    if (this.halted || this.isInactive()) {
      return false;
    }
    this.pendingUpdates.push(update);
    if (this.pendingUpdates.length > 256) {
      this.pendingUpdates = [Y.mergeUpdates(this.pendingUpdates)];
    }
    if (!this.batchTimer && this.port.canFlush()) {
      this.batchTimer = setTimeout(() => {
        this.batchTimer = null;
        this.flush();
      }, this.coalesceMs);
    }
    return true;
  }

  public flush(): boolean {
    this.clearTimers();
    if (this.halted || this.isInactive() || !this.port.canFlush()) {
      return false;
    }
    if (this.pendingUpdates.length === 0) {
      return true;
    }

    const updatesToEmit = this.pendingUpdates;
    this.pendingUpdates = [];
    const encodedPayload = encodeMergedYjsUpdates(updatesToEmit);

    this.port.emitBatch(encodedPayload, (res) => {
      if (this.isInactive()) return;
      const ackResult = classifySyncAck(res);
      switch (ackResult.kind) {
        case 'ok':
          this.retryAttempt = 0;
          this.port.onBatchSucceeded?.();
          if (this.pendingUpdates.length === 0) {
            this.port.onOutboxDrained?.();
          }
          return;

        case 'rejected_size_limit':
          this.retryAttempt = 0;
          this.port.onSizeLimitRejection?.(ackResult.error, res);
          return;

        case 'rejected_auth':
          this.halt();
          this.port.onPermanentAuthRejection?.(ackResult.code, res);
          return;

        case 'transient_error': {
          this.port.onTransientFailure?.(ackResult.error);
          if (this.halted) return;
          const rawMerged =
            updatesToEmit.length === 1 ? updatesToEmit[0] : Y.mergeUpdates(updatesToEmit);
          this.pendingUpdates = [rawMerged, ...this.pendingUpdates];
          this.scheduleRetry();
          return;
        }

        default:
          assertNever(ackResult);
      }
    });

    return true;
  }

  private scheduleRetry(): void {
    if (this.halted || this.isInactive() || this.retryTimer) {
      return;
    }
    const { delayMs, nextAttempt } = computeBackoffDelayMs(this.retryAttempt);
    this.retryAttempt = nextAttempt;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (!this.halted && !this.isInactive() && this.pendingUpdates.length > 0) {
        this.flush();
      }
    }, delayMs);
  }

  public halt(): void {
    this.halted = true;
    this.pendingUpdates = [];
    this.retryAttempt = 0;
    this.clearTimers();
  }

  public resume(): void {
    if (this.disposed) return;
    this.halted = false;
  }

  public clear(): void {
    this.pendingUpdates = [];
    this.retryAttempt = 0;
    this.clearTimers();
  }

  public dispose(): void {
    this.disposed = true;
    this.clear();
  }
}
