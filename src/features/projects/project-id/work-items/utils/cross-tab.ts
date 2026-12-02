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
