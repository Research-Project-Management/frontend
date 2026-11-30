'use client';

/**
 * SidebarPanelHeader.tsx
 *
 * Canonical Viewlet Header for Primary Sidebar (Core Workbench Shell).
 */

import React from 'react';
import { X } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

export interface SidebarPanelHeaderProps {
  title: React.ReactNode;
  children?: React.ReactNode;
  onClose?: () => void;
  className?: string;
  closeAriaLabel?: string;
  bordered?: boolean;
}

export function SidebarPanelHeader({
  title,
  children,
  onClose,
  className,
  closeAriaLabel = 'Close panel',
  bordered = false,
}: SidebarPanelHeaderProps) {
  return (
    <div
      className={cn(
        'flex h-9 shrink-0 items-center justify-between px-3 select-none',
        bordered && 'border-b border-border',
        className,
      )}
    >
      <div className="flex items-center gap-1.5 min-w-0 flex-1 mr-2">
        {typeof title === 'string' ? (
          <span className="font-semibold text-13 text-foreground tracking-tight truncate">
            {title}
          </span>
        ) : (
          title
        )}
      </div>

      <div className="flex items-center gap-0.5 shrink-0">
        {children}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={closeAriaLabel}
            title={closeAriaLabel}
            className="flex size-6 items-center justify-center rounded-sm text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer"
          >
            <X className="size-3.5 shrink-0" />
          </button>
        )}
      </div>
    </div>
  );
}

export default SidebarPanelHeader;
