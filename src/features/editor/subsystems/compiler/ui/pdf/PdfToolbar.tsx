'use client';

/**
 * PdfToolbar.tsx
 *
 * Scoped Viewer Toolbar for PDF Preview (Block 6: UI Features Layer).
 * Location: `features/editor/subsystems/compiler/ui/PdfToolbar.tsx`
 *
 * Unified PDF viewer header toolbar:
 * - Left: Compile Button (with options dropdown), Logs and output files, Download PDF
 * - Right: Page Pagination, Zoom Controls
 */

import React, { useRef, useState, useEffect } from 'react';
import { FileText, Download, MoreHorizontal } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/components/ui/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { CompileButton } from '../CompileButton';
import { PdfPaginationControls } from './PdfPagination';
import { PdfZoomControls } from './PdfZoom';
import { Button } from '@/shared/components/ui/button';

export interface PdfToolbarProps {
  onCompile: () => void;
  onClearCacheAndCompile?: () => void;
  onStopCompilation?: () => void;

  // Zoom
  scale: number;
  autoFit: boolean;
  fitMode?: 'width' | 'height' | 'auto';
  onToggleAutoFit: () => void;
  onSetFitMode?: (mode: 'width' | 'height' | 'auto') => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onSetScale?: (scale: number) => void;

  // Pages
  pageNumber?: number;
  numPages: number;
  onPrevPage: () => void;
  onNextPage: () => void;
  onJumpToPage?: (page: number) => void;

  // Actions
  pdfUrl?: string | null;
  showLog?: boolean;
  onToggleLog?: () => void;
  onDownload?: () => void;
  errorCount?: number;
  warningCount?: number;
  isDetached?: boolean;
}

export const PdfToolbar = React.memo(function PdfToolbar({
  onCompile,
  onClearCacheAndCompile,
  onStopCompilation,
  scale,
  autoFit,
  fitMode,
  onToggleAutoFit,
  onSetFitMode,
  onZoomIn,
  onZoomOut,
  onSetScale,
  pageNumber,
  numPages,
  onPrevPage,
  onNextPage,
  onJumpToPage,
  pdfUrl = null,
  showLog = false,
  onToggleLog,
  onDownload,
  errorCount = 0,
  warningCount = 0,
  isDetached = false,
}: PdfToolbarProps) {
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [sizeTier, setSizeTier] = useState<'narrow' | 'compact' | 'wide'>('compact');

  useEffect(() => {
    const el = toolbarRef.current;
    if (!el) return undefined;

    let rafId: number | null = null;
    let pendingWidth: number | null = null;

    const commit = (w: number) => {
      if (w <= 0) return;
      const nextTier: 'narrow' | 'compact' | 'wide' =
        w < 340 ? 'narrow' : w < 460 ? 'compact' : 'wide';
      setSizeTier((prev) => (prev === nextTier ? prev : nextTier));
    };

    const initialWidth = el.getBoundingClientRect().width;
    if (initialWidth > 0) {
      commit(initialWidth);
    }

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          pendingWidth = entry.contentRect.width;
        }
      }
      if (rafId === null && pendingWidth !== null) {
        rafId = requestAnimationFrame(() => {
          rafId = null;
          if (pendingWidth !== null) {
            const latest = pendingWidth;
            pendingWidth = null;
            commit(latest);
          }
        });
      }
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, []);

  return (
    <div
      ref={toolbarRef}
      role="toolbar"
      aria-label="PDF viewer controls"
      className="h-9 bg-surface px-2 flex items-center justify-between gap-1.5 shrink-0 select-none border-b border-border overflow-x-auto scrollbar-none"
    >
      {/* 1. Left section: Compilation & Download actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        {!isDetached && (
          <>
            <CompileButton
              onCompile={onCompile}
              onClearCacheAndCompile={onClearCacheAndCompile}
              onStopCompilation={onStopCompilation}
            />

            {/* Logs and output files */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost"
                  type="button"
                  onClick={onToggleLog}
                  aria-label={
                    errorCount > 0
                      ? `Logs and output files (${errorCount} error${errorCount > 1 ? 's' : ''})`
                      : warningCount > 0
                        ? `Logs and output files (${warningCount} warning${warningCount > 1 ? 's' : ''})`
                        : 'Logs and output files'
                  }
                  className={cn('px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal', 'size-7 relative flex items-center justify-center rounded-md transition-colors cursor-pointer select-none outline-none focus-visible:ring-1 focus-visible:ring-border after:absolute after:-inset-1.5 after:content-[\'\']',
                    showLog
                      ? 'bg-muted text-foreground font-medium'
                      : 'text-foreground hover:bg-muted',
                  )}
                >
                  <FileText className="size-3.5 shrink-0" />
                  {errorCount > 0 ? (
                    <span
                      data-testid="compiler-error-badge"
                      className="absolute -top-0.5 -right-0.5 flex min-w-3.5 h-3.5 px-1 items-center justify-center rounded-full text-10 font-mono font-semibold bg-destructive text-destructive-foreground leading-none"
                    >
                      {errorCount > 99 ? '99+' : errorCount}
                    </span>
                  ) : warningCount > 0 ? (
                    <span
                      data-testid="compiler-warning-badge"
                      className="absolute -top-0.5 -right-0.5 flex min-w-3.5 h-3.5 px-1 items-center justify-center rounded-full text-10 font-mono font-semibold bg-warning text-warning-foreground leading-none"
                    >
                      {warningCount > 99 ? '99+' : warningCount}
                    </span>
                  ) : null}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={6} className="text-xs">
                {showLog
                  ? 'Back to PDF'
                  : errorCount > 0
                    ? `Logs (${errorCount} error${errorCount > 1 ? 's' : ''})`
                    : warningCount > 0
                      ? `Logs (${warningCount} warning${warningCount > 1 ? 's' : ''})`
                      : 'Logs'}
              </TooltipContent>
            </Tooltip>
          </>
        )}

        {/* Download PDF (Pure icon button with tooltip) */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost"
              type="button"
              onClick={onDownload}
              disabled={!pdfUrl}
              aria-label="Download PDF"
              className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal disabled:pointer-events-auto size-7 relative flex items-center justify-center rounded-md text-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer select-none outline-none focus-visible:ring-1 focus-visible:ring-border after:absolute after:-inset-1.5 after:content-['']"
            >
              <Download className="size-3.5 shrink-0" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6} className="text-xs">
            Download PDF
          </TooltipContent>
        </Tooltip>
      </div>

      {/* 2. Right section: Pagination -> Zoom */}
      <div className="flex items-center gap-1 shrink-0 select-none">
        {/* 2.1 Pagination Controls (^ v [ 1 ] / N) */}
        <PdfPaginationControls
          pageNumber={pageNumber}
          numPages={numPages}
          onPrevPage={onPrevPage}
          onNextPage={onNextPage}
          onJumpToPage={onJumpToPage}
          className="px-0.5"
        />

        {/* 2.2 Zoom Controls: inline when wide/compact, or overflow '...' popover when narrow (< 340px) */}
        {sizeTier !== 'narrow' ? (
          <>
            <div className="h-4 w-px bg-border/60 mx-0.5 shrink-0" aria-hidden="true" />
            <PdfZoomControls
              scale={scale}
              autoFit={autoFit}
              fitMode={fitMode}
              compact={sizeTier !== 'wide'}
              onToggleAutoFit={onToggleAutoFit}
              onSetFitMode={onSetFitMode}
              onZoomIn={onZoomIn}
              onZoomOut={onZoomOut}
              onSetScale={onSetScale}
            />
          </>
        ) : (
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost"
                type="button"
                aria-label="More PDF controls"
                title="Zoom & fit controls"
                className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal size-7 relative flex items-center justify-center rounded-md text-foreground hover:bg-muted transition-colors cursor-pointer select-none outline-none focus-visible:ring-1 focus-visible:ring-border after:absolute after:-inset-1.5 after:content-['']"
              >
                <MoreHorizontal className="size-3.5 shrink-0" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" sideOffset={6} className="w-auto p-1.5 shadow-overlay">
              <PdfZoomControls
                scale={scale}
                autoFit={autoFit}
                fitMode={fitMode}
                compact={false}
                onToggleAutoFit={onToggleAutoFit}
                onSetFitMode={onSetFitMode}
                onZoomIn={onZoomIn}
                onZoomOut={onZoomOut}
                onSetScale={onSetScale}
              />
            </PopoverContent>
          </Popover>
        )}
      </div>
    </div>
  );
});

export default PdfToolbar;
