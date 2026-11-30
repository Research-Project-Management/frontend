'use client';

/**
 * Toast notification system inspired by Plane.so (@plane/propel) design tokens
 * Flat SaaS Elevation, solid semantic circular badges, and 1px neutral border.
 * Strictly ephemeral notifications — no inline interactive action buttons or clutter.
 */

import * as React from 'react';
import { Toaster as SonnerToaster } from 'sonner';
import {
  TOAST_ICONS,
  ToastSuccessIcon,
  ToastErrorIcon,
  ToastWarningIcon,
  ToastInfoIcon,
  ToastLoadingIcon,
} from './toast-icons';

type ToasterProps = React.ComponentProps<typeof SonnerToaster>;

export function Toaster({ ...props }: ToasterProps) {
  return (
    <SonnerToaster
      position="bottom-right"
      expand={false}
      visibleToasts={2}
      duration={2400}
      gap={10}
      offset="16px"
      closeButton={false}
      icons={{
        success: TOAST_ICONS.success,
        error: TOAST_ICONS.error,
        warning: TOAST_ICONS.warning,
        info: TOAST_ICONS.info,
        loading: TOAST_ICONS.loading,
      }}
      toastOptions={{
        classNames: {
          toast: 'group toast font-sans',
          title: 'font-medium',
          description: 'text-muted-foreground',
          actionButton: '!hidden',
          cancelButton: '!hidden',
          closeButton: '!hidden',
        },
      }}
      {...props}
    />
  );
}
