'use client';

/**
 * PdfZoomControls.tsx
 *
 * Zoom level controls for PDF viewer (Block 6: UI Features Layer).
 * Location: `features/editor/subsystems/compiler/ui/PdfZoomControls.tsx`
 */

import React from 'react';
import { Plus, Minus, ChevronDown, Check } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/shared/components/ui/dropdown-menu';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { Button } from '@/shared/components/ui/button';

export interface PdfZoomControlsProps {
  scale: number;
  autoFit: boolean;
  fitMode?: 'width' | 'height' | 'auto';
  onToggleAutoFit: () => void;
  onSetFitMode?: (mode: 'width' | 'height' | 'auto') => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onSetScale?: (scale: number) => void;
  compact?: boolean;
}

const ZOOM_PRESETS = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 2.5, 3.0];

export const PdfZoomControls = React.memo(function PdfZoomControls({
  scale,
  autoFit,
  fitMode = 'width',
  onToggleAutoFit,
  onSetFitMode,
  onZoomIn,
  onZoomOut,
  onSetScale,
  compact = false,
}: PdfZoomControlsProps) {
  const percentage = Math.round(scale * 100);
  const fitLabel =
    fitMode === 'height' ? 'Fit Page' : fitMode === 'auto' ? 'Auto' : 'Fit Width';

  return (
    <div className="flex items-center gap-0.5 select-none">
      {!compact && (
        <>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost"
                type="button"
                onClick={onZoomOut}
                aria-label="Zoom out"
                className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal size-7 flex items-center justify-center rounded-md text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-border relative after:absolute after:-inset-1.5 after:content-['']"
              >
                <Minus className="size-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>Zoom out</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost"
                type="button"
                onClick={onZoomIn}
                aria-label="Zoom in"
                className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal size-7 flex items-center justify-center rounded-md text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-border relative after:absolute after:-inset-1.5 after:content-['']"
              >
                <Plus className="size-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>Zoom in</TooltipContent>
          </Tooltip>
        </>
      )}

      {/* Preset Dropdown */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost"
            type="button"
            aria-label="Select zoom level"
            className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-2 text-inherit whitespace-normal h-7 px-2 flex items-center gap-1 rounded-md text-xs font-sans tabular-nums font-medium text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-border relative after:absolute after:-inset-1 after:content-['']"
          >
            <span>{autoFit ? fitLabel : `${percentage}%`}</span>
            <ChevronDown className="size-3 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="center"
          sideOffset={4}
          className="w-32 p-1 text-xs bg-popover text-popover-foreground border border-border shadow-overlay rounded-md z-50 select-none"
        >
          <DropdownMenuItem
            onClick={() => {
              if (onSetFitMode) onSetFitMode('width');
              else onToggleAutoFit();
            }}
            className="flex items-center justify-between px-2 py-1.5 rounded-sm hover:bg-muted cursor-pointer"
          >
            <span>Fit Width</span>
            {autoFit && fitMode !== 'height' && fitMode !== 'auto' && (
              <Check className="size-3.5 text-primary" />
            )}
          </DropdownMenuItem>

          <DropdownMenuItem
            onClick={() => {
              if (onSetFitMode) onSetFitMode('height');
              else onToggleAutoFit();
            }}
            className="flex items-center justify-between px-2 py-1.5 rounded-sm hover:bg-muted cursor-pointer"
          >
            <span>Fit Page</span>
            {autoFit && fitMode === 'height' && (
              <Check className="size-3.5 text-primary" />
            )}
          </DropdownMenuItem>

          <DropdownMenuItem
            onClick={() => {
              if (onSetFitMode) onSetFitMode('auto');
              else onToggleAutoFit();
            }}
            className="flex items-center justify-between px-2 py-1.5 rounded-sm hover:bg-muted cursor-pointer"
          >
            <span>Auto Zoom</span>
            {autoFit && fitMode === 'auto' && (
              <Check className="size-3.5 text-primary" />
            )}
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          {ZOOM_PRESETS.map((preset) => {
            const isSelected = !autoFit && Math.abs(scale - preset) < 0.05;
            return (
              <DropdownMenuItem
                key={preset}
                onClick={() => onSetScale?.(preset)}
                className="flex items-center justify-between px-2 py-1 rounded-sm hover:bg-muted cursor-pointer"
              >
                <span>{Math.round(preset * 100)}%</span>
                {isSelected && <Check className="size-3.5 text-primary" />}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
});

export default PdfZoomControls;
