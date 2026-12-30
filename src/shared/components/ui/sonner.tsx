'use client';

import * as React from 'react';
import { Toaster as SonnerToaster } from 'sonner';
import { TOAST_ICONS } from './toast-icons';

type ToasterProps = React.ComponentProps<typeof SonnerToaster>;

export function Toaster({ ...props }: ToasterProps) {
  return (
    <SonnerToaster
      position="bottom-right"
      closeButton
      expand={false}
      visibleToasts={3}
      duration={2400}
      gap={8}
      offset={16}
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
        },
      }}
      {...props}
    />
  );
}
