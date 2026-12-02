'use client';

import React, { createContext, useContext, useId } from 'react';
import { ResponsiveContainer, Tooltip } from 'recharts';
import { cn } from '@/shared/lib/utils';

export type ChartConfig = Record<
  string,
  {
    label: string;
    color: string;
  }
>;

const ChartContext = createContext<ChartConfig>({});

export interface ChartContainerProps {
  config: ChartConfig;
  className?: string;
  children: React.ReactElement;
}

export function ChartContainer({
  config,
  className,
  children,
}: ChartContainerProps) {
  const uniqueId = useId().replace(/:/g, '');
  const styleVars: Record<string, string> = {};
  for (const [key, item] of Object.entries(config)) {
    styleVars[`--color-${key}`] = item.color;
  }

  return (
    <ChartContext.Provider value={config}>
      <div
        data-chart={uniqueId}
        style={styleVars as React.CSSProperties}
        className={cn('w-full text-11', className)}
      >
        <ResponsiveContainer width="100%" height="100%">
          {children}
        </ResponsiveContainer>
      </div>
    </ChartContext.Provider>
  );
}

export const ChartTooltip = Tooltip;

interface TooltipPayloadEntry {
  dataKey?: string | number;
  name?: string;
  value?: number | string;
  color?: string;
}

export interface ChartTooltipContentProps {
  active?: boolean;
  payload?: readonly TooltipPayloadEntry[];
  label?: string;
  labelFormatter?: (label: string) => string;
}

export function ChartTooltipContent({
  active,
  payload,
  label,
  labelFormatter,
}: ChartTooltipContentProps) {
  const config = useContext(ChartContext);

  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const formattedLabel =
    label && labelFormatter ? labelFormatter(label) : label;

  return (
    <div className="min-w-[140px] rounded-md border border-border bg-card px-2.5 py-2 text-12 text-foreground">
      {formattedLabel && (
        <p className="mb-1.5 text-11 font-medium text-muted-foreground tabular-nums">
          {formattedLabel}
        </p>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const key = String(entry.dataKey ?? entry.name ?? idx);
          const itemConfig = config[key];
          const dotColor = itemConfig?.color ?? entry.color ?? 'var(--primary)';
          const displayLabel = itemConfig?.label ?? entry.name ?? key;

          return (
            <div
              key={key}
              className="flex items-center justify-between gap-4 text-12 tabular-nums"
            >
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <span
                  className="size-2 rounded-full shrink-0"
                  style={{ backgroundColor: dotColor }}
                  aria-hidden="true"
                />
                <span>{displayLabel}</span>
              </span>
              <span className="font-medium text-foreground">{entry.value}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
