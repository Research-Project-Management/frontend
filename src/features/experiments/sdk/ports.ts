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
