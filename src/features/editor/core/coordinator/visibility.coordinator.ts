/**
 * visibility.coordinator.ts
 *
 * Tab Visibility & CRDT/Lifecycle Hibernation Coordinator (Coordinators Layer).
 *
 * Responsibilities:
 * - Monitors Page Visibility API (document.visibilityState).
 * - Triggers the registered flush handler whenever the tab is hidden to push dirty buffers to the server.
 * - Hibernates expensive background tasks (linter, spellcheck, dirty polling) while hidden.
 * - Manages CRDT Awareness status (online -> away/hibernated -> online).
 * - Coordinates gentle re-awakening upon tab return.
 */

import { logger } from '@/shared/lib/logger';

type VisibilityLifecycleState = 'active' | 'hibernated';

class VisibilityCoordinator {
  private currentState: VisibilityLifecycleState = 'active';
  private initialized = false;
  private hiddenTimestamp: number | null = null;
  private listeners = new Set<(state: VisibilityLifecycleState) => void>();
  private awarenessCallbacks = new Set<(isOnline: boolean) => void>();
  private flushHandlers = new Set<() => Promise<void>>();

  constructor() {
    this.init();
  }

  public init(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined' || this.initialized) {
      return;
    }
    this.initialized = true;

    this.currentState = document.visibilityState === 'visible' ? 'active' : 'hibernated';

    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  public dispose(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.listeners.clear();
    this.initialized = false;
  }

  public registerAwarenessHandler(handler: (isOnline: boolean) => void): () => void {
    this.awarenessCallbacks.add(handler);
    return () => {
      this.awarenessCallbacks.delete(handler);
    };
  }

  public registerFlushHandler(handler: () => Promise<void>): () => void {
    this.flushHandlers.add(handler);
    return () => {
      this.flushHandlers.delete(handler);
    };
  }

  public isTabActive(): boolean {
    return this.currentState === 'active';
  }

  public getState(): VisibilityLifecycleState {
    return this.currentState;
  }

  public getHibernationDurationMs(): number {
    if (this.currentState === 'active' || !this.hiddenTimestamp) return 0;
    return Date.now() - this.hiddenTimestamp;
  }

  public subscribe(callback: (state: VisibilityLifecycleState) => void): () => void {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  private handleVisibilityChange = (): void => {
    const isVisible = document.visibilityState === 'visible';
    const nextState: VisibilityLifecycleState = isVisible ? 'active' : 'hibernated';

    if (this.currentState === nextState) return;
    this.currentState = nextState;

    if (nextState === 'hibernated') {
      this.hiddenTimestamp = Date.now();
      for (const handler of this.flushHandlers) {
        void handler();
      }
      for (const cb of this.awarenessCallbacks) {
        cb(false);
      }
    } else {
      this.hiddenTimestamp = null;
      for (const cb of this.awarenessCallbacks) {
        cb(true);
      }
    }

    this.notify();
  };

  private notify(): void {
    for (const listener of this.listeners) {
      try {
        listener(this.currentState);
      } catch (err) {
        logger.error('[VisibilityCoordinator] Listener error', err);
      }
    }
  }
}

export const visibilityCoordinator = new VisibilityCoordinator();
