'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Input } from '@/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import type {
  MetricDirection,
  SearchParameterSpec,
  SecondaryObjectiveSpec,
} from '../types/sweep.types';

interface SweepSearchSpaceSectionProps {
  searchSpace: Record<string, SearchParameterSpec>;
  onSearchSpaceChange: React.Dispatch<
    React.SetStateAction<Record<string, SearchParameterSpec>>
  >;
  secondaryObjectives: SecondaryObjectiveSpec[];
  onSecondaryObjectivesChange: React.Dispatch<
    React.SetStateAction<SecondaryObjectiveSpec[]>
  >;
  enableAsha: boolean;
  onEnableAshaChange: (next: boolean) => void;
  maxTrials: string;
  onMaxTrialsChange: (val: string) => void;
}

export function SweepSearchSpaceSection({
  searchSpace,
  onSearchSpaceChange,
  secondaryObjectives,
  onSecondaryObjectivesChange,
  enableAsha,
  onEnableAshaChange,
  maxTrials,
  onMaxTrialsChange,
}: SweepSearchSpaceSectionProps) {
  const [paramKeyDraft, setParamKeyDraft] = useState('lr');
  const [paramMinDraft, setParamMinDraft] = useState('0.00001');
  const [paramMaxDraft, setParamMaxDraft] = useState('0.001');
  const [paramLogScale, setParamLogScale] = useState(true);

  const [secKeyDraft, setSecKeyDraft] = useState('');
  const [secDirDraft, setSecDirDraft] = useState<MetricDirection>('minimize');

  return (
    <div className="rounded-md border border-border bg-muted/20 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-11 font-medium text-foreground">Search Space</span>
        <label className="inline-flex items-center gap-1.5 text-11 text-foreground cursor-pointer">
          <Checkbox
            checked={enableAsha}
            onCheckedChange={(v) => onEnableAshaChange(Boolean(v))}
            className="size-3.5 border-border"
          />
          <span>ASHA early stopping</span>
        </label>
      </div>

      <div className="grid grid-cols-[1fr_76px_76px_auto_auto] items-center gap-1.5">
        <Input
          value={paramKeyDraft}
          onChange={(e) => setParamKeyDraft(e.target.value)}
          placeholder="param (lr)"
          aria-label="Parameter name"
          className="h-7 text-11 font-mono bg-background border-border rounded-sm"
        />
        <Input
          value={paramMinDraft}
          onChange={(e) => setParamMinDraft(e.target.value)}
          placeholder="min"
          aria-label="Min value"
          className="h-7 text-11 font-mono bg-background border-border rounded-sm"
        />
        <Input
          value={paramMaxDraft}
          onChange={(e) => setParamMaxDraft(e.target.value)}
          placeholder="max"
          aria-label="Max value"
          className="h-7 text-11 font-mono bg-background border-border rounded-sm"
        />
        <label className="inline-flex items-center gap-1 text-11 font-mono text-muted-foreground cursor-pointer px-1">
          <Checkbox
            checked={paramLogScale}
            onCheckedChange={(v) => setParamLogScale(Boolean(v))}
            className="size-3 border-border"
          />
          <span>log</span>
        </label>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            const k = paramKeyDraft.trim();
            const mn = Number(paramMinDraft);
            const mx = Number(paramMaxDraft);
            if (!k || !Number.isFinite(mn) || !Number.isFinite(mx) || mx < mn) return;
            onSearchSpaceChange((prev) => ({
              ...prev,
              [k]: {
                type: 'float',
                min: mn,
                max: mx,
                log: paramLogScale && mn > 0 && mx > 0,
              },
            }));
            setParamKeyDraft('');
          }}
          className="h-7 px-2.5 text-11 font-medium rounded-sm shadow-none cursor-pointer"
        >
          Add
        </Button>
      </div>

      {Object.keys(searchSpace).length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(searchSpace).map(([k, spec]) => (
            <span
              key={k}
              className="inline-flex items-center gap-1 rounded-sm border border-border bg-background pl-2 pr-1 py-0.5 font-mono text-10 text-foreground"
            >
              <span>
                {k}:{' '}
                {spec.type === 'categorical'
                  ? spec.choices.join('|')
                  : `[${spec.min}, ${spec.max}]${spec.type === 'float' && spec.log ? ' log' : ''}`}
              </span>
              <button
                type="button"
                aria-label={`Remove parameter ${k}`}
                onClick={() =>
                  onSearchSpaceChange((prev) => {
                    const next = { ...prev };
                    delete next[k];
                    return next;
                  })
                }
                className="inline-flex size-4 items-center justify-center rounded-xs text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
              >
                <X className="size-2.5" strokeWidth={1.5} />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Multi-objective MOTPE Secondary Objectives */}
      <div className="border-t border-border/60 pt-2 space-y-1.5">
        <span className="text-11 font-medium text-foreground">
          Secondary Objectives
        </span>
        <div className="grid grid-cols-[1fr_104px_auto] items-center gap-1.5">
          <Input
            value={secKeyDraft}
            onChange={(e) => setSecKeyDraft(e.target.value)}
            placeholder="latency_ms"
            aria-label="Secondary objective key"
            className="h-7 text-11 font-mono bg-background border-border rounded-sm"
          />
          <Select
            value={secDirDraft}
            onValueChange={(v) => setSecDirDraft(v as MetricDirection)}
          >
            <SelectTrigger
              size="sm"
              className="data-[size=sm]:h-7 text-11 bg-background border-border rounded-sm cursor-pointer"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent
              position="popper"
              className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
            >
              <SelectItem value="minimize" className="text-11 py-1 px-2">
                Minimize
              </SelectItem>
              <SelectItem value="maximize" className="text-11 py-1 px-2">
                Maximize
              </SelectItem>
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              const clean = secKeyDraft.trim();
              if (!clean || secondaryObjectives.some((o) => o.key === clean)) return;
              onSecondaryObjectivesChange((prev) => [
                ...prev,
                { key: clean, direction: secDirDraft },
              ]);
              setSecKeyDraft('');
            }}
            className="h-7 px-2.5 text-11 font-medium rounded-sm shadow-none cursor-pointer"
          >
            Add
          </Button>
        </div>

        {secondaryObjectives.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {secondaryObjectives.map((obj) => (
              <span
                key={obj.key}
                className="inline-flex items-center gap-1 rounded-sm border border-border bg-background pl-2 pr-1 py-0.5 font-mono text-10 text-foreground"
              >
                <span>
                  {obj.key} ({obj.direction === 'minimize' ? '↓' : '↑'})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onSecondaryObjectivesChange((prev) =>
                      prev.filter((o) => o.key !== obj.key),
                    )
                  }
                  className="inline-flex size-4 items-center justify-center rounded-xs text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                >
                  <X className="size-2.5" strokeWidth={1.5} />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 pt-0.5">
        <span className="text-11 text-muted-foreground">Max trials budget</span>
        <Input
          value={maxTrials}
          onChange={(e) => onMaxTrialsChange(e.target.value)}
          placeholder="24"
          aria-label="Max trials"
          className="h-7 w-20 text-11 font-mono text-right bg-background border-border rounded-sm"
        />
      </div>
    </div>
  );
}
