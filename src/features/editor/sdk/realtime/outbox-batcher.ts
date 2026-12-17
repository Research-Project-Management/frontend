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
  readonly ackTimeoutMs?: number;
}

export class OutboxBatcher {
  private pendingUpdates: Uint8Array[] = [];
  private readonly inFlightBatches = new Map<
    number,
    { update: Uint8Array; timer: ReturnType<typeof setTimeout> }
  >();
  private nextBatchId = 1;
  private batchTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryAttempt = 0;
  private halted = false;
  private disposed = false;
  private readonly port: OutboxBatcherPort;
  private readonly coalesceMs: number;
  private readonly ackTimeoutMs: number;

  constructor(port: OutboxBatcherPort) {
    this.port = port;
    this.coalesceMs = port.coalesceMs ?? 20;
    this.ackTimeoutMs = port.ackTimeoutMs ?? 10_000;
  }

  public get pendingCount(): number {
    return this.pendingUpdates.length + this.inFlightBatches.size;
  }

  public get inFlightCount(): number {
    return this.inFlightBatches.size;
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

  private compactPendingIfNeeded(): void {
    if (this.pendingUpdates.length > 256) {
      this.pendingUpdates = [Y.mergeUpdates(this.pendingUpdates)];
    }
  }

  private prependAndCompact(updates: Uint8Array[]): void {
    if (updates.length === 0) return;
    if (this.pendingUpdates.length === 0) {
      this.pendingUpdates = updates.length === 1 ? [updates[0]] : [Y.mergeUpdates(updates)];
      return;
    }
    this.pendingUpdates = [Y.mergeUpdates([...updates, ...this.pendingUpdates])];
  }

  public enqueue(update: Uint8Array): boolean {
    if (this.halted || this.isInactive()) {
      return false;
    }
    this.pendingUpdates.push(update);
    this.compactPendingIfNeeded();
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
    const mergedUpdate =
      updatesToEmit.length === 1 ? updatesToEmit[0] : Y.mergeUpdates(updatesToEmit);
    const encodedPayload = encodeMergedYjsUpdates([mergedUpdate]);
    const batchId = this.nextBatchId++;
    let settled = false;

    const requeueTransient = (error?: string) => {
      this.port.onTransientFailure?.(error);
      if (this.halted || this.isInactive()) return;
      this.prependAndCompact([mergedUpdate]);
      this.scheduleRetry();
    };

    const timeoutTimer = setTimeout(() => {
      if (settled) return;
      settled = true;
      this.inFlightBatches.delete(batchId);
      if (!this.isInactive()) requeueTransient('ack_timeout');
    }, this.ackTimeoutMs);

    this.inFlightBatches.set(batchId, { update: mergedUpdate, timer: timeoutTimer });

    this.port.emitBatch(encodedPayload, (res) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutTimer);
      this.inFlightBatches.delete(batchId);
      if (this.isInactive()) return;
      const ackResult = classifySyncAck(res);
      switch (ackResult.kind) {
        case 'ok':
          this.retryAttempt = 0;
          this.port.onBatchSucceeded?.();
          if (this.pendingUpdates.length === 0 && this.inFlightBatches.size === 0) {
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
          requeueTransient(ackResult.error);
          return;
        }

        default:
          assertNever(ackResult);
      }
    });

    return true;
  }

  public requeueInFlightOnDisconnect(): void {
    if (this.inFlightBatches.size === 0) return;
    const restored: Uint8Array[] = [];
    for (const entry of this.inFlightBatches.values()) {
      clearTimeout(entry.timer);
      restored.push(entry.update);
    }
    this.inFlightBatches.clear();
    if (!this.halted && !this.isInactive() && restored.length > 0) {
      this.prependAndCompact(restored);
    }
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

  private clearInFlight(): void {
    for (const entry of this.inFlightBatches.values()) clearTimeout(entry.timer);
    this.inFlightBatches.clear();
  }

  public halt(): void {
    this.halted = true;
    this.pendingUpdates = [];
    this.retryAttempt = 0;
    this.clearTimers();
    this.clearInFlight();
  }

  public resume(): void {
    if (this.disposed) return;
    this.halted = false;
  }

  public clear(): void {
    this.pendingUpdates = [];
    this.retryAttempt = 0;
    this.clearTimers();
    this.clearInFlight();
  }

  public dispose(): void {
    this.disposed = true;
    this.clear();
  }
}
