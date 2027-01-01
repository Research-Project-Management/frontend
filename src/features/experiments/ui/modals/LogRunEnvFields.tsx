'use client';

import React from 'react';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import type { ProtocolItem } from '../../subsystems/reproducibility/types/repro.types';
import type { SweepItem } from '../../subsystems/sweeps/types/sweep.types';

export const NONE_OPTION = '__none__';

interface LogRunEnvFieldsProps {
  groupSweeps: SweepItem[];
  protocols: ProtocolItem[];
  sweepId: string;
  onSweepChange: (val: string) => void;
  protocolId: string;
  onProtocolChange: (val: string) => void;
  device: string;
  onDeviceChange: (val: string) => void;
  benchmarkName?: string;
  onBenchmarkNameChange?: (val: string) => void;
}

export function LogRunEnvFields({
  groupSweeps,
  protocols,
  sweepId,
  onSweepChange,
  protocolId,
  onProtocolChange,
  device,
  onDeviceChange,
  benchmarkName = '',
  onBenchmarkNameChange,
}: LogRunEnvFieldsProps) {
  const trimPastedValue = (onChange: (value: string) => void) => (event: React.ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    onChange(event.clipboardData.getData('text').trim());
  };

  return (
    <>
      {(groupSweeps.length > 0 || protocols.length > 0) && (
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5 min-w-0">
            <Label htmlFor="log-run-sweep" className="text-12 font-medium text-foreground">
              Sweep
            </Label>
            <Select
              value={sweepId}
              onValueChange={onSweepChange}
              disabled={groupSweeps.length === 0}
            >
              <SelectTrigger
                id="log-run-sweep"
                size="sm"
                className="w-full min-w-0 text-13 bg-background border-border rounded-md cursor-pointer"
              >
                <SelectValue placeholder="None" />
              </SelectTrigger>
              <SelectContent
                position="popper"
                className="w-[var(--radix-select-trigger-width)] max-w-[min(22rem,calc(100vw-2rem))] max-h-60 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
              >
                <SelectItem value={NONE_OPTION} className="text-13 rounded-md py-1.5 px-2">
                  None
                </SelectItem>
                {groupSweeps.map((sw) => (
                  <SelectItem key={sw.id} value={sw.id} className="text-13 rounded-md py-1.5 px-2">
                    {sw.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5 min-w-0">
            <Label htmlFor="log-run-protocol" className="text-12 font-medium text-foreground">
              Protocol
            </Label>
            <Select
              value={protocolId}
              onValueChange={onProtocolChange}
              disabled={protocols.length === 0}
            >
              <SelectTrigger
                id="log-run-protocol"
                size="sm"
                className="w-full min-w-0 text-13 bg-background border-border rounded-md cursor-pointer"
              >
                <SelectValue placeholder="None" />
              </SelectTrigger>
              <SelectContent
                position="popper"
                className="w-[var(--radix-select-trigger-width)] max-w-[min(22rem,calc(100vw-2rem))] max-h-60 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
              >
                <SelectItem value={NONE_OPTION} className="text-13 rounded-md py-1.5 px-2">
                  None
                </SelectItem>
                {protocols.map((p) => (
                  <SelectItem key={p.id} value={p.id} className="text-13 rounded-md py-1.5 px-2">
                    {p.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5 min-w-0">
          <Label htmlFor="log-run-device" className="text-12 font-medium text-foreground">
            Device
          </Label>
          <Input
            id="log-run-device"
            value={device}
            onChange={(e) => onDeviceChange(e.target.value)}
            onPaste={trimPastedValue(onDeviceChange)}
            placeholder="Enter device"
            className="h-8 text-13 bg-background border-border rounded-md placeholder:text-muted-foreground"
          />
        </div>

        <div className="space-y-1.5 min-w-0">
          <Label htmlFor="log-run-benchmark" className="text-12 font-medium text-foreground">
            Benchmark
          </Label>
          <Input
            id="log-run-benchmark"
            value={benchmarkName}
            onChange={(e) => onBenchmarkNameChange?.(e.target.value)}
            onPaste={trimPastedValue((value) => onBenchmarkNameChange?.(value))}
            placeholder="Enter benchmark"
            className="h-8 text-13 font-mono bg-background border-border rounded-md placeholder:text-muted-foreground"
          />
        </div>

      </div>
    </>
  );
}
