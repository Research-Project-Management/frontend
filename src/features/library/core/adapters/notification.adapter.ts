'use client';

import { toast } from 'sonner';

interface LibraryNotifyOptions {
  id?: string | number;
  description?: string;
}

/**
 * Single Notification Adapter for `features/library`.
 * Centralizes toast delivery so `ports.bootstrap.ts` and `core/` depend on
 * one adapter rather than scattering direct `sonner` imports.
 */
export const libraryNotify = {
  loading: (message: string, options?: LibraryNotifyOptions) => {
    toast.loading(message, options);
  },
  success: (message: string, options?: LibraryNotifyOptions) => {
    toast.success(message, options);
  },
  error: (message: string, options?: LibraryNotifyOptions) => {
    toast.error(message, options);
  },
  info: (message: string, options?: LibraryNotifyOptions) => {
    toast.info(message, options);
  },
  warning: (message: string, options?: LibraryNotifyOptions) => {
    toast.warning(message, options);
  },
  dismiss: (id?: string | number) => {
    toast.dismiss(id);
  },
};
