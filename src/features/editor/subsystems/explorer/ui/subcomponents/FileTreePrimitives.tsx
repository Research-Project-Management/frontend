'use client';

/**
 * FileTreePrimitives.tsx
 *
 * Micro-components and primitives for tree row rendering in File Explorer:
 * - IndentGuides: Visual guides showing hierarchy depth
 * - InlineInput: Input for creating a new file or folder inline in the tree
 * - RenameInput: Input for inline renaming with keyboard shortcuts
 * - RowActions: Dropdown menu trigger for row-level actions
 */

import React from 'react';
import { Loader2, MoreVertical } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';

export function IndentGuides({ depth }: { depth: number }) {
  if (depth <= 0) return null;
  return (
    <>
      {Array.from({ length: depth }).map((_, i) => (
        <span key={i} className="shrink-0 w-3.5 flex justify-center self-stretch">
          <span className="w-px h-full bg-border/60" />
        </span>
      ))}
    </>
  );
}

export function InlineInput({
  icon: Icon,
  iconColor,
  value,
  onChange,
  placeholder,
  onCommit,
  onCancel,
  isPending,
  depth = 0,
}: {
  icon: React.ElementType;
  iconColor?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  onCommit: () => void;
  onCancel: () => void;
  isPending?: boolean;
  depth?: number;
}) {
  const handledRef = React.useRef(false);
  const isPendingRef = React.useRef(Boolean(isPending));
  const inputRef = React.useRef<HTMLInputElement>(null);
  const readyForBlurRef = React.useRef(false);

  React.useEffect(() => {
    isPendingRef.current = Boolean(isPending);
    if (!isPending) {
      handledRef.current = false;
    }
  }, [isPending]);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
      readyForBlurRef.current = true;
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div
      className="flex h-7.5 items-center w-full rounded-md px-2 bg-muted/50 border border-border/60 transition-colors select-none"
    >
      <IndentGuides depth={depth} />
      {depth > 0 && <span className="w-3.5 shrink-0" aria-hidden="true" />}
      <Icon
        className={cn(
          'size-4 shrink-0 mr-1.5',
          iconColor ?? 'text-foreground',
        )}
        strokeWidth={1.5}
      />
      <Input
        ref={inputRef}
        type="text"
        name="newItemName"
        value={value}
        onChange={(e) => {
          handledRef.current = false;
          onChange(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            if (handledRef.current || isPendingRef.current) return;
            handledRef.current = true;
            onCommit();
            queueMicrotask(() => {
              if (!isPendingRef.current) {
                handledRef.current = false;
              }
            });
          }
          if (e.key === 'Escape') {
            e.preventDefault();
            if (isPendingRef.current) return;
            handledRef.current = true;
            onCancel();
          }
        }}
        onBlur={() => {
          if (!readyForBlurRef.current || handledRef.current || isPendingRef.current) return;
          handledRef.current = true;
          if (value.trim()) {
            onCommit();
            queueMicrotask(() => {
              if (!isPendingRef.current) {
                handledRef.current = false;
              }
            });
          } else {
            onCancel();
          }
        }}
        placeholder={placeholder}
        aria-label={placeholder || 'Item name'}
        disabled={isPending}
        className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] h-full flex-1 min-w-0 bg-transparent text-12 font-medium tracking-tight text-foreground placeholder:text-muted-foreground/60 outline-none border-0 focus:outline-none focus:ring-0 focus-visible:ring-0 focus-visible:outline-none shadow-none px-0.5 py-0"
      />
      {isPending && (
        <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none text-foreground shrink-0 ml-1.5" />
      )}
    </div>
  );
}

export function RenameInput({
  value,
  onChange,
  onCommit,
  onCancel,
  isPending,
}: {
  value: string;
  onChange: (v: string) => void;
  onCommit: () => void;
  onCancel: () => void;
  isPending?: boolean;
}) {
  const handledRef = React.useRef(false);
  const isPendingRef = React.useRef(Boolean(isPending));
  const inputRef = React.useRef<HTMLInputElement>(null);
  const readyForBlurRef = React.useRef(false);

  React.useEffect(() => {
    isPendingRef.current = Boolean(isPending);
    if (!isPending) {
      handledRef.current = false;
    }
  }, [isPending]);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
      readyForBlurRef.current = true;
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="flex-1 min-w-0 flex items-center">
      <Input
        ref={inputRef}
        type="text"
        name="renameItemName"
        value={value}
        onChange={(e) => {
          handledRef.current = false;
          onChange(e.target.value);
        }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') {
            e.preventDefault();
            if (handledRef.current || isPendingRef.current) return;
            handledRef.current = true;
            onCommit();
            queueMicrotask(() => {
              if (!isPendingRef.current) {
                handledRef.current = false;
              }
            });
          }
          if (e.key === 'Escape') {
            e.preventDefault();
            if (isPendingRef.current) return;
            handledRef.current = true;
            onCancel();
          }
        }}
        onBlur={() => {
          if (!readyForBlurRef.current || handledRef.current || isPendingRef.current) return;
          handledRef.current = true;
          if (value.trim()) {
            onCommit();
            queueMicrotask(() => {
              if (!isPendingRef.current) {
                handledRef.current = false;
              }
            });
          } else {
            onCancel();
          }
        }}
        aria-label="Rename file"
        disabled={isPending}
        className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] h-6 w-full bg-background/80 text-12 font-medium tracking-tight text-foreground border border-border/60 rounded px-1.5 py-0 outline-none focus:outline-none focus:ring-0 focus-visible:ring-0 focus-visible:outline-none shadow-none placeholder:text-muted-foreground/60"
      />
      {isPending && (
        <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none text-foreground shrink-0 ml-1.5" />
      )}
    </div>
  );
}

export function RowActions({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <DropdownMenu>
      <Tooltip delayDuration={300}>
        <DropdownMenuTrigger asChild>
          <TooltipTrigger asChild>
            <Button variant="ghost"
              type="button"
              aria-label="Options"
              onClick={(e) => e.stopPropagation()}
              className={cn('px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal', 'flex size-6 shrink-0 items-center justify-center rounded-md text-foreground opacity-60 sm:opacity-0 group-hover/row:opacity-100 data-[state=open]:opacity-100 focus-visible:opacity-100 hover:bg-muted transition-opacity hover:transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-foreground relative after:absolute after:-inset-1.5 after:content-[\'\']',
                className,
              )}
            >
              <MoreVertical className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
            </Button>
          </TooltipTrigger>
        </DropdownMenuTrigger>
        <TooltipContent side="top" className="text-11">
          Options
        </TooltipContent>
      </Tooltip>
      <DropdownMenuContent
        side="bottom"
        align="end"
        sideOffset={4}
        collisionPadding={12}
        onCloseAutoFocus={(e) => e.preventDefault()}
        className="w-56 p-1.5 rounded-md border border-border bg-popover text-popover-foreground z-50 shadow-raised-200 space-y-0.5 select-none text-13"
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
