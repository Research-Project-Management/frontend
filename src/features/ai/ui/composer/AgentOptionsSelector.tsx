'use client';

import React from 'react';
import { Check, SlidersHorizontal } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/components/ui/popover';
import { Switch } from '@/shared/components/ui/switch';
import { cn } from '@/shared/lib/utils';
import { useAiPresetsQuery } from '../../engine/queries';
import type { AutonomyLevel } from '../../types/context';

const AUTONOMY_OPTIONS: ReadonlyArray<{
  value: AutonomyLevel;
  label: string;
  hint: string;
}> = [
  {
    value: 'supervised',
    label: 'Supervised',
    hint: 'Ask confirmation before mutations',
  },
  {
    value: 'balanced',
    label: 'Balanced',
    hint: 'Auto-run safe steps, confirm writes',
  },
  {
    value: 'autonomous',
    label: 'Autonomous',
    hint: 'Execute multi-step plans automatically',
  },
];

export interface AgentOptionsSelectorProps {
  compact?: boolean;
  disabled?: boolean;
  planMode?: boolean;
  onPlanModeChange?: (enabled: boolean) => void;
  autonomyLevel?: AutonomyLevel | null;
  onAutonomyLevelChange?: (level: AutonomyLevel) => void;
  presetId?: string | null;
  onPresetIdChange?: (presetId: string | null) => void;
}

export function AgentOptionsSelector({
  compact = false,
  disabled = false,
  planMode = false,
  onPlanModeChange,
  autonomyLevel = 'balanced',
  onAutonomyLevelChange,
  presetId = null,
  onPresetIdChange,
}: AgentOptionsSelectorProps) {
  const { data: presets = [] } = useAiPresetsQuery();
  const effectiveAutonomy: AutonomyLevel = autonomyLevel ?? 'balanced';
  const activePreset = presets.find((p) => p.id === presetId) ?? null;

  const hasCustomOptions =
    Boolean(planMode) || effectiveAutonomy !== 'balanced' || Boolean(presetId);

  const summaryLabel = planMode
    ? 'Plan'
    : activePreset
      ? activePreset.name
      : effectiveAutonomy !== 'balanced'
        ? AUTONOMY_OPTIONS.find((o) => o.value === effectiveAutonomy)?.label
        : null;

  if (!onPlanModeChange && !onAutonomyLevelChange && !onPresetIdChange) {
    return null;
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label="Agent mode and preset options"
          className={cn(
            'inline-flex items-center gap-1 rounded-md transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring select-none max-w-[150px]',
            hasCustomOptions
              ? 'bg-ai/10 text-ai hover:bg-ai/15'
              : 'text-muted-foreground hover:text-foreground hover:bg-muted data-[state=open]:bg-ai/10 data-[state=open]:text-ai',
            compact ? 'h-7 px-2 text-11' : 'h-8 px-2 text-12',
            disabled && 'opacity-40 cursor-not-allowed',
          )}
        >
          <SlidersHorizontal className="size-3.5 shrink-0" aria-hidden="true" />
          {summaryLabel && (
            <span className="truncate font-medium">{summaryLabel}</span>
          )}
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        side="top"
        sideOffset={8}
        className="w-72 p-3 rounded-lg shadow-overlay border border-border bg-popover text-foreground select-none space-y-3"
      >
        {onPlanModeChange && (
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-12 font-medium text-foreground">Plan Mode</p>
              <p className="text-11 text-muted-foreground leading-snug">
                Require a reviewable plan before executing actions.
              </p>
            </div>
            <Switch
              checked={planMode}
              onCheckedChange={onPlanModeChange}
              aria-label="Toggle Plan Mode"
            />
          </div>
        )}

        {onAutonomyLevelChange && (
          <div className="space-y-1.5 border-t border-border pt-2.5">
            <p className="text-11 font-medium text-muted-foreground">
              Autonomy level
            </p>
            <div className="grid grid-cols-3 gap-1 rounded-md bg-muted/60 p-0.5">
              {AUTONOMY_OPTIONS.map((opt) => {
                const selected = effectiveAutonomy === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onAutonomyLevelChange(opt.value)}
                    className={cn(
                      'px-1.5 py-1 rounded-sm text-11 font-medium transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                      selected
                        ? 'bg-background text-ai border border-border'
                        : 'text-muted-foreground hover:text-foreground border border-transparent',
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <p className="text-11 text-muted-foreground">
              {AUTONOMY_OPTIONS.find((o) => o.value === effectiveAutonomy)?.hint}
            </p>
          </div>
        )}

        {onPresetIdChange && presets.length > 0 && (
          <div className="space-y-1.5 border-t border-border pt-2.5">
            <p className="text-11 font-medium text-muted-foreground">
              Agent preset
            </p>
            <div className="space-y-0.5 max-h-40 overflow-y-auto">
              <button
                type="button"
                onClick={() => onPresetIdChange(null)}
                className={cn(
                  'w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-left text-12 transition-colors cursor-pointer hover:bg-muted',
                  !presetId ? 'font-medium text-foreground' : 'text-foreground/85',
                )}
              >
                <span className="truncate">Default (Adaptive)</span>
                {!presetId && <Check className="size-3.5 text-ai shrink-0" />}
              </button>
              {presets.map((preset) => {
                const selected = presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onPresetIdChange(preset.id)}
                    className={cn(
                      'w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-left transition-colors cursor-pointer hover:bg-muted',
                      selected ? 'bg-ai/5' : '',
                    )}
                  >
                    <div className="min-w-0">
                      <p
                        className={cn(
                          'text-12 truncate',
                          selected ? 'font-medium text-ai' : 'text-foreground',
                        )}
                      >
                        {preset.name}
                      </p>
                      <p className="text-11 text-muted-foreground line-clamp-1">
                        {preset.description}
                      </p>
                    </div>
                    {selected && <Check className="size-3.5 text-ai shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
