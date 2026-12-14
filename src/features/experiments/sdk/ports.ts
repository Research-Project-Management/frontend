export interface NotificationOptions {
  id?: string | number;
  description?: string;
}

export interface NotificationPort {
  success: (message: string, options?: NotificationOptions) => void;
  error: (message: string, options?: NotificationOptions) => void;
  info: (message: string, options?: NotificationOptions) => void;
}

const noopNotificationPort: NotificationPort = {
  success: () => {},
  error: () => {},
  info: () => {},
};

let activeNotificationPort: NotificationPort = noopNotificationPort;

export function registerExperimentsNotificationPort(port: NotificationPort): () => void {
  activeNotificationPort = port;
  return () => {
    if (activeNotificationPort === port) {
      activeNotificationPort = noopNotificationPort;
    }
  };
}

export const sdkNotify: NotificationPort = {
  success: (message, options) => activeNotificationPort.success(message, options),
  error: (message, options) => activeNotificationPort.error(message, options),
  info: (message, options) => activeNotificationPort.info(message, options),
};

export function extractToastErrorReason(err: unknown, title?: string): string | undefined {
  if (!(err instanceof Error)) return undefined;
  const msg = err.message?.trim();
  if (!msg) return undefined;
  if (/^request failed with status code \d+$/i.test(msg)) return undefined;
  if (/^(network error|failed to fetch)$/i.test(msg)) {
    return 'Check your network connection and try again.';
  }
  if (title && msg.toLowerCase() === title.toLowerCase()) return undefined;
  return msg;
}

export function sdkNotifyError(title: string, err: unknown, id: string): void {
  sdkNotify.error(title, {
    id,
    description: extractToastErrorReason(err, title),
  });
}

let isExperimentsRealtimeActive: () => boolean = () => false;
let subscribeRealtimeStatus: (listener: () => void) => () => void = () => () => {};

export function registerExperimentsRealtimeStatusPort(
  checkActive: () => boolean,
): () => void {
  isExperimentsRealtimeActive = checkActive;
  return () => {
    if (isExperimentsRealtimeActive === checkActive) {
      isExperimentsRealtimeActive = () => false;
    }
  };
}

export function registerExperimentsRealtimeSubscribePort(
  subscribe: (listener: () => void) => () => void,
): () => void {
  subscribeRealtimeStatus = subscribe;
  return () => {
    if (subscribeRealtimeStatus === subscribe) {
      subscribeRealtimeStatus = () => () => {};
    }
  };
}

export function isExperimentsRealtimeConnected(): boolean {
  return isExperimentsRealtimeActive();
}

export function subscribeExperimentsRealtimeStatus(listener: () => void): () => void {
  return subscribeRealtimeStatus(listener);
}
