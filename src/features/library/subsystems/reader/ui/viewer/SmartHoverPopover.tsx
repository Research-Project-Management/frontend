'use client';

import { useState } from 'react';
import { Columns2, CornerDownRight } from 'lucide-react';
import {
  useFloating,
  offset,
  flip,
  shift,
  arrow,
  autoUpdate,
} from '@floating-ui/react';
import type { SemanticOverlayEntry } from '@/features/library/subsystems/reader/core/reader.view-model';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/components/ui/button';

export interface SmartHoverCardData {
  kind: 'Reference' | 'Figure' | 'Table' | 'Section' | 'Link';
  entries: SemanticOverlayEntry[];
  anchorRect: { left: number; top: number; width: number; height: number };
}

export function ViewerSmartHoverPopover({
  card,
  onCancelDismiss,
  onScheduleDismiss,
  onPopoverHoverChange,
  onDismiss,
  onJumpToPage,
  onOpenInSplitView,
}: {
  card: SmartHoverCardData;
  onCancelDismiss: () => void;
  onScheduleDismiss: () => void;
  onPopoverHoverChange?: (hovered: boolean) => void;
  onDismiss?: () => void;
  onJumpToPage?: (page: number) => void;
  onOpenInSplitView?: (page: number) => void;
}) {
  const [arrowEl, setArrowEl] = useState<HTMLSpanElement | null>(null);
  const { refs, floatingStyles, placement, middlewareData } = useFloating({
    placement: 'bottom',
    middleware: [
      offset(8),
      flip({ padding: 12 }),
      shift({ padding: 12 }),
      arrow({ element: arrowEl, padding: 14 }),
    ],
    whileElementsMounted: autoUpdate,
  });

  const isTopPlacement = placement.startsWith('top');
  const arrowX = middlewareData.arrow?.x;

  const formatEntryLine = (entry: SemanticOverlayEntry): string => {
    if (entry.rawFallback) return entry.rawFallback;
    const segments: string[] = [];
    if (entry.authors) segments.push(entry.authors.replace(/\.+$/, ''));
    if (entry.title) segments.push(entry.title.replace(/\.+$/, ''));
    if (entry.venueYear) segments.push(entry.venueYear.replace(/\.+$/, ''));
    return segments.length > 0 ? `${segments.join('. ')}.` : entry.badge;
  };

  return (
    <>
      <div
        ref={refs.setReference}
        aria-hidden="true"
        className="absolute pointer-events-none z-[6]"
        style={{
          left: card.anchorRect.left,
          top: card.anchorRect.top,
          width: card.anchorRect.width,
          height: card.anchorRect.height,
        }}
      />
      <div
        ref={refs.setFloating}
        data-smart-hover-popover="true"
        role="status"
        aria-label={`${card.kind} preview`}
        onMouseEnter={() => {
          onPopoverHoverChange?.(true);
          onCancelDismiss();
        }}
        onMouseLeave={() => {
          onPopoverHoverChange?.(false);
          onScheduleDismiss();
        }}
        style={floatingStyles}
        className="z-40 w-[min(360px,calc(100vw-1.5rem))] rounded-md border border-border bg-popover text-popover-foreground shadow-raised-200 px-3.5 py-2.5 font-sans animate-in fade-in duration-100 select-text"
      >
        <span
          ref={setArrowEl}
          aria-hidden="true"
          style={arrowX !== undefined ? { left: `${arrowX}px` } : undefined}
          className={cn(
            'absolute size-2.5 rotate-45 border-border bg-popover pointer-events-none',
            isTopPlacement
              ? '-bottom-[5px] border-r border-b'
              : '-top-[5px] border-l border-t',
          )}
        />
        <div className="max-h-56 overflow-y-auto divide-y divide-border-subtle">
          {card.entries.map((entry, idx) => {
            const text = formatEntryLine(entry);
            return (
              <div
                key={`${entry.badge}-${idx}`}
                className={cn(
                  card.entries.length > 1 && idx > 0 && 'pt-2',
                  card.entries.length > 1 && idx < card.entries.length - 1 && 'pb-2',
                )}
              >
                <p className="text-12 leading-[1.55] text-foreground">
                  {card.entries.length > 1 && (
                    <span className="font-mono text-11 text-muted-foreground mr-1.5">
                      {entry.badge}
                    </span>
                  )}
                  {entry.externalUrl ? (
                    <a
                      href={entry.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline break-all"
                    >
                      {text}
                    </a>
                  ) : (
                    <span>{text}</span>
                  )}
                </p>
                {typeof entry.targetPage === 'number' &&
                  entry.targetPage >= 1 &&
                  (onJumpToPage || onOpenInSplitView) && (
                    <div className="mt-1.5 flex items-center gap-1.5">
                      {onJumpToPage && (
                        <Button variant="ghost"
                          type="button"
                          onClick={() => {
                            onJumpToPage(entry.targetPage!);
                            onDismiss?.();
                          }}
                          aria-label={`Jump to page ${entry.targetPage}`}
                          className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2 text-inherit hover:bg-transparent hover:bg-background inline-flex items-center gap-1 h-6 px-2 rounded border border-border bg-background hover:bg-muted text-11 text-foreground cursor-pointer transition-colors"
                        >
                          <CornerDownRight className="size-3 shrink-0" strokeWidth={1.5} />
                          <span>Go to p. {entry.targetPage}</span>
                        </Button>
                      )}
                      {onOpenInSplitView && (
                        <Button variant="ghost"
                          type="button"
                          onClick={() => {
                            onOpenInSplitView(entry.targetPage!);
                            onDismiss?.();
                          }}
                          aria-label={`Open page ${entry.targetPage} in split view`}
                          className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2 text-inherit hover:bg-transparent hover:bg-background inline-flex items-center gap-1 h-6 px-2 rounded border border-border bg-background hover:bg-muted text-11 text-foreground cursor-pointer transition-colors"
                        >
                          <Columns2 className="size-3 shrink-0" strokeWidth={1.5} />
                          <span>Split view</span>
                        </Button>
                      )}
                    </div>
                  )}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
