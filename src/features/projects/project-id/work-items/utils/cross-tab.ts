/**
 * Lightweight native BroadcastChannel bridge for cross-tab work-item sync.
 * Mirrors the BroadcastChannel architecture used in `features/editor/sdk/realtime/cross-tab.ts`.
 */

export type WorkItemsCrossTabEvent =
  | {
      type: 'INVALIDATE_PROJECT';
      projectId: string;
      senderId: string;
      timestamp: number;
    }
  | {
      type: 'ITEM_MUTATED';
      projectId: string;
      workItemId?: string;
      senderId: string;
      timestamp: number;
    }
  | {
      type: 'ITEM_DELETED';
      projectId: string;
      workItemId: string;
      senderId: string;
      timestamp: number;
    };

const CHANNEL_NAME = 'flux:work-items:cross-tab:v1';

const TAB_SENDER_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `tab_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

let sharedChannel: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null;
  }
  if (!sharedChannel) {
    try {
      sharedChannel = new BroadcastChannel(CHANNEL_NAME);
    } catch (_err) {
      // BroadcastChannel unavailable in restricted contexts (e.g. opaque origins)
      return null;
    }
  }
  return sharedChannel;
}

export function broadcastWorkItemsMutation(projectId?: string, workItemId?: string): void {
  if (!projectId) return;
  const ch = getChannel();
  if (!ch) return;
  const message: WorkItemsCrossTabEvent = {
    type: 'ITEM_MUTATED',
    projectId,
    workItemId,
    senderId: TAB_SENDER_ID,
    timestamp: Date.now(),
  };
  try {
    ch.postMessage(message);
  } catch (_err) {
    // Ignore closed channel or serialization errors
  }
}

export function broadcastWorkItemDeleted(projectId?: string, workItemId?: string): void {
  if (!projectId || !workItemId) return;
  const ch = getChannel();
  if (!ch) return;
  const message: WorkItemsCrossTabEvent = {
    type: 'ITEM_DELETED',
    projectId,
    workItemId,
    senderId: TAB_SENDER_ID,
    timestamp: Date.now(),
  };
  try {
    ch.postMessage(message);
  } catch (_err) {
    // Ignore closed channel or serialization errors
  }
}

export function subscribeWorkItemsCrossTab(
  projectId: string,
  onRemoteEvent: (event: WorkItemsCrossTabEvent) => void,
): () => void {
  const ch = getChannel();
  if (!ch || !projectId) return () => undefined;

  const handleMessage = (ev: MessageEvent<WorkItemsCrossTabEvent>) => {
    const data = ev.data;
    if (!data || data.senderId === TAB_SENDER_ID) return;
    if (data.projectId !== projectId) return;
    onRemoteEvent(data);
  };

  ch.addEventListener('message', handleMessage);
  return () => {
    ch.removeEventListener('message', handleMessage);
  };
}

/**
 * Acquires a per-project Web Lock (`navigator.locks`) so only one tab acts as the
 * active leader for background sync / socket coordination when multiple tabs are open.
 * Gracefully falls back to immediate leadership when Web Locks API is unavailable.
 */
export function acquireWorkItemsLeaderLock(
  projectId: string,
  onLeaderChange: (isLeader: boolean) => void,
): () => void {
  if (
    !projectId ||
    typeof navigator === 'undefined' ||
    !navigator.locks ||
    typeof navigator.locks.request !== 'function'
  ) {
    onLeaderChange(true);
    return () => onLeaderChange(false);
  }

  let released = false;
  let releaseResolver: (() => void) | null = null;
  const abortController = new AbortController();

  void navigator.locks
    .request(
      `flux:work-items:leader:${projectId}`,
      { mode: 'exclusive', signal: abortController.signal },
      () =>
        new Promise<void>((resolve) => {
          if (released) {
            resolve();
            return;
          }
          releaseResolver = resolve;
          onLeaderChange(true);
        }),
    )
    .catch(() => {
      // Lock request aborted on unmount — expected cleanup path
    });

  return () => {
    released = true;
    abortController.abort();
    onLeaderChange(false);
    releaseResolver?.();
    releaseResolver = null;
  };
}
