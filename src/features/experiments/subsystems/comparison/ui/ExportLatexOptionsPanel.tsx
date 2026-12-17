'use client';

import React from 'react';
import type { UseFormRegister } from 'react-hook-form';
import { z } from 'zod';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import { cn } from '@/shared/lib/utils';
import type { LatexFormatStyle } from '../types/compare.types';
import { Button } from '@/shared/components/ui/button';

export type LatexExportMode = LatexFormatStyle | 'macros';

export const EXPORT_MODES: ReadonlyArray<{ id: LatexExportMode; label: string }> = [
  { id: 'booktabs', label: 'Table · Booktabs' },
  { id: 'ieee', label: 'Table · IEEEtran' },
  { id: 'plain', label: 'Table · Plain' },
  { id: 'macros', label: 'Prose Macros' },
];

export const exportLatexSchema = z.object({
  mode: z.enum(['booktabs', 'ieee', 'plain', 'macros']),
  chosenKeys: z.array(z.string()),
  caption: z.string(),
  tableLabel: z.string(),
  highlightBest: z.boolean(),
  groupBySeed: z.boolean(),
  includeSignificance: z.boolean(),
  useSiunitx: z.boolean(),
  selectedPageId: z.string(),
  targetFilePath: z.string(),
});

export type ExportLatexFormValues = z.infer<typeof exportLatexSchema>;

export const BASE_LATEX_DEFAULTS: ExportLatexFormValues = {
  mode: 'booktabs',
  chosenKeys: [],
  caption: '',
  tableLabel: '',
  highlightBest: true,
  groupBySeed: false,
  includeSignificance: true,
  useSiunitx: false,
  selectedPageId: '',
  targetFilePath: 'tables/results.tex',
};

type BooleanLatexField = 'groupBySeed' | 'includeSignificance' | 'useSiunitx' | 'highlightBest';

interface ExportLatexOptionsPanelProps {
  allMetricKeys: readonly string[];
  chosenKeys: readonly string[];
  onToggleMetricKey: (key: string) => void;
  isMacros: boolean;
  groupBySeed: boolean;
  includeSignificance: boolean;
  useSiunitx: boolean;
  highlightBest: boolean;
  onToggleOption: (field: BooleanLatexField, value: boolean) => void;
  register: UseFormRegister<ExportLatexFormValues>;
}

export function ExportLatexOptionsPanel({
  allMetricKeys,
  chosenKeys,
  onToggleMetricKey,
  isMacros,
  groupBySeed,
  includeSignificance,
  useSiunitx,
  highlightBest,
  onToggleOption,
  register,
}: ExportLatexOptionsPanelProps) {
  const toggleItems: ReadonlyArray<{
    field: BooleanLatexField;
    label: string;
    checked: boolean;
    visible: boolean;
  }> = [
    { field: 'groupBySeed', label: 'Aggregate seeds', checked: groupBySeed, visible: !isMacros },
    {
      field: 'includeSignificance',
      label: 'p-value markers',
      checked: includeSignificance,
      visible: !isMacros && groupBySeed,
    },
    { field: 'useSiunitx', label: 'siunitx', checked: useSiunitx, visible: !isMacros },
    { field: 'highlightBest', label: 'Highlight best', checked: highlightBest, visible: !isMacros },
  ];

  return (
    <div className="rounded-md border border-border bg-muted/20 p-3 space-y-3">
      <div className="space-y-1.5">
        <Label className="text-12 font-medium text-foreground">Metrics</Label>
        {allMetricKeys.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {allMetricKeys.map((key) => {
              const active = chosenKeys.includes(key);
              return (
                <Button variant="ghost"
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onToggleMetricKey(key)}
                  className={cn(
                    'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2', 'h-6 px-2 rounded-sm border font-mono text-11 cursor-pointer transition-colors',
                    active
                      ? 'border-foreground/30 bg-muted text-foreground font-medium'
                      : 'border-border bg-background text-muted-foreground hover:text-foreground',
                  )}
                >
                  {key}
                </Button>
              );
            })}
          </div>
        ) : (
          <p className="text-12 text-muted-foreground">No scalar metrics recorded</p>
        )}
      </div>

      {isMacros ? (
        <p className="text-12 text-muted-foreground leading-relaxed">
          Generates deterministic <code className="font-mono text-11">\providecommand</code> macros
          for inline prose so numbers stay synchronized with empirical runs.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {toggleItems
              .filter((item) => item.visible)
              .map((item) => (
                <label
                  key={item.field}
                  className="inline-flex items-center gap-1.5 text-12 text-foreground cursor-pointer select-none"
                >
                  <Checkbox
                    checked={item.checked}
                    onCheckedChange={(v) => onToggleOption(item.field, Boolean(v))}
                    className="size-3.5 border-border data-[state=checked]:border-primary"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <Label htmlFor="latex-caption" className="text-12 font-medium text-foreground">
                Caption
              </Label>
              <Input
                id="latex-caption"
                placeholder="Enter table caption"
                className="h-8 text-12 bg-background border-border rounded-md placeholder:text-muted-foreground"
                {...register('caption')}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="latex-label" className="text-12 font-medium text-foreground">
                Label
              </Label>
              <Input
                id="latex-label"
                placeholder="tab:results"
                className="h-8 text-12 font-mono bg-background border-border rounded-md placeholder:text-muted-foreground"
                {...register('tableLabel')}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
