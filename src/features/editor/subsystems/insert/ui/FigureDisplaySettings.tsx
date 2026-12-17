'use client';

import React from 'react';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Input } from '@/shared/components/ui/input';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/components/ui/button';

const WIDTH_PRESETS = [
  { id: '0.5\\linewidth', label: '50%' },
  { id: '0.8\\linewidth', label: '80%' },
  { id: '1.0\\linewidth', label: '100%' },
  { id: '\\textwidth', label: 'Full' },
];

export interface FigureDisplaySettingsProps {
  width: string;
  onWidthChange: (value: string) => void;
  centering: boolean;
  onCenteringChange: (value: boolean) => void;
  caption: string;
  onCaptionChange: (value: string) => void;
  effectiveLabel: string;
  onLabelChange: (value: string) => void;
}

export function FigureDisplaySettings({
  width,
  onWidthChange,
  centering,
  onCenteringChange,
  caption,
  onCaptionChange,
  effectiveLabel,
  onLabelChange,
}: FigureDisplaySettingsProps) {
  return (
    <div className="space-y-2.5 pt-2.5 border-t border-border">
      <div className="flex flex-wrap items-center gap-2">
        <label
          htmlFor="figure-width-input"
          className="text-11 font-medium text-muted-foreground w-14 shrink-0"
        >
          Width
        </label>
        <div className="flex flex-wrap items-center gap-1.5 flex-1">
          {WIDTH_PRESETS.map((p) => (
            <Button variant="ghost"
              key={p.id}
              type="button"
              title={p.id}
              onClick={() => onWidthChange(p.id)}
              className={cn(
                'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2.5', 'h-7 px-2.5 text-11 font-medium rounded-sm border transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                width === p.id
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background border-border text-foreground hover:bg-muted',
              )}
            >
              {p.label}
            </Button>
          ))}
          <Input
            id="figure-width-input"
            value={width}
            onChange={(e) => onWidthChange(e.target.value)}
            placeholder="8cm"
            className="h-7 w-32 text-xs font-mono bg-background"
          />
        </div>

        <label className="flex items-center gap-1.5 text-xs font-medium text-foreground cursor-pointer shrink-0 ml-auto">
          <Checkbox
            checked={centering}
            onCheckedChange={(c) => onCenteringChange(Boolean(c))}
          />
          <span>Center</span>
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="flex items-center gap-2">
          <label
            htmlFor="figure-caption-input"
            className="text-11 font-medium text-muted-foreground w-14 shrink-0"
          >
            Caption
          </label>
          <Input
            id="figure-caption-input"
            value={caption}
            onChange={(e) => onCaptionChange(e.target.value)}
            placeholder="Describe what the figure shows…"
            className="h-8 text-xs rounded-md border-border bg-background flex-1"
          />
        </div>
        <div className="flex items-center gap-2">
          <label
            htmlFor="figure-label-input"
            className="text-11 font-medium text-muted-foreground shrink-0"
          >
            Label
          </label>
          <Input
            id="figure-label-input"
            value={effectiveLabel}
            onChange={(e) => onLabelChange(e.target.value)}
            placeholder="fig:label"
            className="h-8 text-xs font-mono rounded-md border-border bg-background flex-1"
          />
        </div>
      </div>
      {Boolean(effectiveLabel.trim() && !caption.trim()) && (
        <p className="text-11 text-muted-foreground">
          Caption required for numbered <code className="font-mono">\ref</code>
        </p>
      )}
    </div>
  );
}
