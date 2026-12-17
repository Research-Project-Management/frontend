'use client';

import React, { useId } from 'react';
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/shared/components/ui/chart';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { cn } from '@/shared/lib/utils';
import type {
  ProjectThroughputSeries,
  ThroughputRange,
} from '../types/analytics.types';
import { Button } from "@/shared/components/ui/button";

const RANGES: readonly { value: ThroughputRange; label: string }[] = [
  { value: '14d', label: '14d' },
  { value: '30d', label: '30d' },
  { value: '90d', label: '90d' },
];

const THROUGHPUT_CONFIG: ChartConfig = {
  created: { label: 'Created', color: 'var(--muted-foreground)' },
  completed: { label: 'Completed', color: 'var(--primary)' },
};

interface ThroughputChartCardProps {
  data?: ProjectThroughputSeries;
  range: ThroughputRange;
  onRangeChange: (next: ThroughputRange) => void;
  isLoading: boolean;
}

export function ThroughputChartCard({
  data,
  range,
  onRangeChange,
  isLoading,
}: ThroughputChartCardProps) {
  const gradId = useId().replace(/:/g, '');

  return (
    <section
      aria-label="Throughput"
      className="rounded-md border border-border bg-card p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-4">
          <h2 className="text-13 font-semibold tracking-tight text-foreground">
            Throughput
          </h2>
          {data && (
            <div className="flex items-center gap-3 text-11 text-muted-foreground tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="size-1.5 rounded-full bg-muted-foreground shrink-0"
                  aria-hidden="true"
                />
                <span>Created {data.totals.created}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="size-1.5 rounded-full bg-primary shrink-0"
                  aria-hidden="true"
                />
                <span>Completed {data.totals.completed}</span>
              </span>
            </div>
          )}
        </div>

        <div
          role="group"
          aria-label="Time range"
          className="inline-flex items-center rounded-md border border-border bg-muted/40 p-0.5"
        >
          {RANGES.map((opt) => (
            <Button
              key={opt.value}
              type="button"
              onClick={() => onRangeChange(opt.value)}
              variant="ghost" className={cn(
                "h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2 text-inherit hover:bg-background", 'px-2 py-0.5 text-11 font-medium rounded-sm transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary',
                range === opt.value
                  ? 'bg-background text-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {opt.label}
            </Button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <Skeleton className="h-56 w-full rounded-md" />
      ) : !data?.points || data.points.length === 0 ? (
        <div className="h-56 flex items-center justify-center text-12 text-muted-foreground">
          No activity in this period
        </div>
      ) : (
        <ChartContainer config={THROUGHPUT_CONFIG} className="h-56">
          <AreaChart
            data={[...data.points]}
            margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
          >
            <defs>
              <linearGradient
                id={`completed-${gradId}`}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="5%"
                  stopColor="var(--color-completed)"
                  stopOpacity={0.2}
                />
                <stop
                  offset="95%"
                  stopColor="var(--color-completed)"
                  stopOpacity={0}
                />
              </linearGradient>
            </defs>
            <CartesianGrid
              strokeDasharray="2 4"
              stroke="var(--border)"
              vertical={false}
            />
            <XAxis
              dataKey="bucket"
              tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
              tickFormatter={(val: string) => val.slice(5)}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
              tickLine={false}
              axisLine={false}
            />
            <ChartTooltip
              cursor={{ stroke: 'var(--border)', strokeWidth: 1 }}
              content={<ChartTooltipContent />}
            />
            <Area
              type="monotone"
              dataKey="created"
              stroke="var(--color-created)"
              fill="transparent"
              strokeWidth={1.5}
              strokeDasharray="3 3"
            />
            <Area
              type="monotone"
              dataKey="completed"
              stroke="var(--color-completed)"
              fill={`url(#completed-${gradId})`}
              strokeWidth={1.75}
            />
          </AreaChart>
        </ChartContainer>
      )}
    </section>
  );
}
