'use client';

import React, { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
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
  { value: '14d', label: 'Last 14 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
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
  const [showTable, setShowTable] = useState(false);

  return (
    <section
      aria-label="Throughput"
      className="space-y-3 pb-6 border-b border-border/60"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-15 font-semibold tracking-tight text-foreground">
          Created vs Resolved
        </h2>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Select time range"
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-12 font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <span>{RANGES.find((opt) => opt.value === range)?.label ?? range}</span>
              <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-36">
            {RANGES.map((opt) => (
              <DropdownMenuItem
                key={opt.value}
                onSelect={() => onRangeChange(opt.value)}
                className={cn(
                  'text-12 cursor-pointer',
                  range === opt.value && 'font-medium bg-muted/60',
                )}
              >
                {opt.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {isLoading ? (
        <Skeleton className="h-56 w-full rounded-md" />
      ) : !data?.points || data.points.length === 0 ? (
        <div className="h-56 flex items-center justify-center text-12 text-muted-foreground">
          No activity in this period
        </div>
      ) : showTable ? (
        <div className="space-y-2.5">
          <div className="max-h-64 overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-background">
                <tr className="border-b border-border text-12 font-semibold text-foreground">
                  <th className="py-2 pr-4 font-semibold">Date</th>
                  <th className="py-2 px-4 font-semibold text-right">Resolved</th>
                  <th className="py-2 pl-4 font-semibold text-right">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 text-13">
                {data.points.map((pt) => (
                  <tr key={pt.bucket} className="hover:bg-muted/25">
                    <td className="py-2 pr-4 tabular-nums text-foreground">
                      {pt.bucket}
                    </td>
                    <td className="py-2 px-4 text-right tabular-nums text-foreground">
                      {pt.completed}
                    </td>
                    <td className="py-2 pl-4 text-right tabular-nums text-foreground">
                      {pt.created}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            type="button"
            onClick={() => setShowTable(false)}
            className="text-12 font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            Hide data table
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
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
        <div className="flex flex-col gap-2 pt-1">
          <div className="flex items-center gap-4 text-12 text-muted-foreground tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="size-2 rounded-sm bg-muted-foreground shrink-0"
                aria-hidden="true"
              />
              <span>Created {data.totals.created}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="size-2 rounded-sm bg-primary shrink-0"
                aria-hidden="true"
              />
              <span>Completed {data.totals.completed}</span>
            </span>
          </div>
          <div>
            <button
              type="button"
              onClick={() => setShowTable(true)}
              className="text-12 font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              View data table
            </button>
          </div>
        </div>
        </div>
      )}
    </section>
  );
}
