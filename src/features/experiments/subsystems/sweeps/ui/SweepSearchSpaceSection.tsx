'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { Switch } from '@/shared/components/ui/switch';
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
  const [spaceError, setSpaceError] = useState<string | null>(null);

  return (
    <div className="rounded-md border border-border bg-muted/20 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-12 font-medium text-foreground">Search Space</Label>
        <label className="inline-flex items-center gap-2 text-11 text-foreground cursor-pointer select-none">
          <span>ASHA early stopping</span>
          <Switch
            size="sm"
            checked={enableAsha}
            onCheckedChange={(v) => onEnableAshaChange(v)}
          />
        </label>
      </div>

      <div className="space-y-1.5">
        <Input
          value={paramKeyDraft}
          onChange={(e) => setParamKeyDraft(e.target.value)}
          placeholder="Parameter name (e.g. learning_rate)"
          aria-label="Parameter name"
          className="h-7 w-full min-w-0 text-11 font-mono bg-background border-border rounded-md"
        />
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto] items-center gap-1.5">
          <Input
            value={paramMinDraft}
            onChange={(e) => setParamMinDraft(e.target.value)}
            placeholder="min"
            inputMode="decimal"
            aria-label="Min value"
            className="h-7 min-w-0 text-11 font-mono bg-background border-border rounded-md"
          />
          <Input
            value={paramMaxDraft}
            onChange={(e) => setParamMaxDraft(e.target.value)}
            placeholder="max"
            inputMode="decimal"
            aria-label="Max value"
            className="h-7 min-w-0 text-11 font-mono bg-background border-border rounded-md"
          />
          <label className="inline-flex items-center gap-1 text-11 font-mono text-muted-foreground cursor-pointer px-1 select-none">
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
              if (!k) {
                setSpaceError('Enter a parameter name.');
                return;
              }
              if (!Number.isFinite(mn) || !Number.isFinite(mx) || mx < mn) {
                setSpaceError('Min and max must be finite numbers with max ≥ min.');
                return;
              }
              if (paramLogScale && (mn <= 0 || mx <= 0)) {
                setSpaceError('Log scale requires min and max to be > 0.');
                return;
              }
              setSpaceError(null);
              onSearchSpaceChange((prev) => ({
                ...prev,
                [k]: {
                  type: 'float',
                  min: mn,
                  max: mx,
                  log: paramLogScale,
                },
              }));
              setParamKeyDraft('');
            }}
            className="h-7 px-2.5 text-11 font-medium rounded-md shadow-none cursor-pointer"
          >
            Add
          </Button>
        </div>
        {spaceError && (
          <p role="alert" className="text-11 text-destructive">
            {spaceError}
          </p>
        )}
      </div>

      {Object.keys(searchSpace).length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(searchSpace).map(([k, spec]) => (
            <Badge
              key={k}
              variant="outline"
              className="gap-1 bg-background pl-2 pr-1 py-0.5 font-mono text-10 text-foreground"
            >
              <span>
                {k}:{' '}
                {spec.type === 'categorical'
                  ? spec.choices.join('|')
                  : `[${spec.min}, ${spec.max}]${spec.type === 'float' && spec.log ? ' log' : ''}`}
              </span>
              <Button variant="ghost"
                type="button"
                aria-label={`Remove parameter ${k}`}
                onClick={() =>
                  onSearchSpaceChange((prev) => {
                    const next = { ...prev };
                    delete next[k];
                    return next;
                  })
                }
                className="inline-flex size-4 items-center justify-center rounded-xs text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer px-0 py-0 has-[>svg]:px-0 gap-0 font-normal text-[length:inherit] whitespace-normal"
              >
                <X className="size-2.5" strokeWidth={1.5} />
              </Button>
            </Badge>
          ))}
        </div>
      )}

      {/* Multi-objective MOTPE Secondary Objectives */}
      <div className="border-t border-border/60 pt-2 space-y-1.5">
        <Label className="text-12 font-medium text-foreground">
          Secondary Objectives
        </Label>
        <div className="grid grid-cols-[minmax(0,1fr)_108px_auto] items-center gap-1.5">
          <Input
            value={secKeyDraft}
            onChange={(e) => setSecKeyDraft(e.target.value)}
            placeholder="latency_ms"
            aria-label="Secondary objective key"
            className="h-7 min-w-0 text-11 font-mono bg-background border-border rounded-md"
          />
          <Select
            value={secDirDraft}
            onValueChange={(v) => {
              if (v === 'maximize' || v === 'minimize') setSecDirDraft(v);
            }}
          >
            <SelectTrigger
              size="sm"
              aria-label="Secondary objective direction"
              className="w-full min-w-0 data-[size=sm]:h-7 text-11 bg-background border-border rounded-md cursor-pointer"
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
            className="h-7 px-2.5 text-11 font-medium rounded-md shadow-none cursor-pointer"
          >
            Add
          </Button>
        </div>

        {secondaryObjectives.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {secondaryObjectives.map((obj) => (
              <Badge
                key={obj.key}
                variant="outline"
                className="gap-1 bg-background pl-2 pr-1 py-0.5 font-mono text-10 text-foreground"
              >
                <span>
                  {obj.key} ({obj.direction === 'minimize' ? '↓' : '↑'})
                </span>
                <Button variant="ghost"
                  type="button"
                  aria-label={`Remove secondary objective ${obj.key}`}
                  onClick={() =>
                    onSecondaryObjectivesChange((prev) =>
                      prev.filter((o) => o.key !== obj.key),
                    )
                  }
                  className="inline-flex size-4 items-center justify-center rounded-xs text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer px-0 py-0 has-[>svg]:px-0 gap-0 font-normal text-[length:inherit] whitespace-normal"
                >
                  <X className="size-2.5" strokeWidth={1.5} />
                </Button>
              </Badge>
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
          className="h-7 w-20 text-11 font-mono text-right bg-background border-border rounded-md"
        />
      </div>
    </div>
  );
}
