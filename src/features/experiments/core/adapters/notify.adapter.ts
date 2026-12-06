import { toast } from 'sonner';
import type { NotificationPort } from '../../sdk/ports';

export const experimentsNotify: NotificationPort = {
  success: (message, options) => {
    toast.success(message, {
      id: options?.id,
      description: options?.description,
    });
  },
  error: (message, options) => {
    toast.error(message, {
      id: options?.id,
      description: options?.description,
    });
  },
  info: (message, options) => {
    toast.info(message, {
      id: options?.id,
      description: options?.description,
    });
  },
};
