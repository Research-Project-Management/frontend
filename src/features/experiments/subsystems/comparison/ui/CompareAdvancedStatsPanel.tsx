'use client';

import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge } from '@/shared/components/ui/badge';
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/shared/components/ui/chart';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/shared/components/ui/tabs';
import { useAdvancedStatisticsCoordinator } from '../../../core/coordinator/evaluation.coordinator';
import type { CompareMetricDirection } from '../types/compare.types';

interface CompareAdvancedStatsPanelProps {
  spaceId: string | null;
  runIds: string[];
  metricKeys: string[];
  directions: Record<string, CompareMetricDirection>;
}

const CHART_COLORS = [
  'var(--primary)',
  'var(--success)',
  'var(--warning)',
  'var(--destructive)',
  'var(--muted-foreground)',
];

const MARGIN_OPTIONS = [
  { pct: 0.01, label: '±1%' },
  { pct: 0.02, label: '±2%' },
  { pct: 0.05, label: '±5%' },
] as const;

export function CompareAdvancedStatsPanel({
  spaceId,
  runIds,
  metricKeys,
  directions,
}: CompareAdvancedStatsPanelProps) {
  const [selectedMetric, setSelectedMetric] = useState<string>('');
  const [marginPct, setMarginPct] = useState<number>(0.02);

  const activeMetric =
    metricKeys.find((k) => k === selectedMetric) ?? metricKeys[0] ?? null;
  const activeDir = activeMetric ? (directions[activeMetric] ?? 'maximize') : 'maximize';

  const { powerTost, rliable } = useAdvancedStatisticsCoordinator(
    spaceId,
    runIds,
    activeMetric,
    activeDir,
    marginPct,
    Boolean(activeMetric && runIds.length >= 2),
  );

  const displayedMethods = useMemo(
    () => (rliable ? rliable.methods.slice(0, 5) : []),
    [rliable],
  );

  const profileConfig = useMemo<ChartConfig>(() => {
    const cfg: ChartConfig = {};
    displayedMethods.forEach((m, idx) => {
      cfg[`m_${idx}`] = {
        label: m.methodName,
        color: CHART_COLORS[idx % CHART_COLORS.length],
      };
    });
    return cfg;
  }, [displayedMethods]);

  const profileData = useMemo(() => {
    if (!rliable || displayedMethods.length === 0) return [];
    const taus = displayedMethods[0]?.performanceProfile.map((p) => p.tau) ?? [];
    return taus.map((tau, idx) => {
      const point: Record<string, number> = { tau: Number(tau.toFixed(4)) };
      displayedMethods.forEach((m, mIdx) => {
        point[`m_${mIdx}`] = Number(
          (m.performanceProfile[idx]?.fractionAbove ?? 0).toFixed(4),
        );
      });
      return point;
    });
  }, [rliable, displayedMethods]);

  if (!activeMetric || runIds.length < 2) return null;

  const hasTostTable = Boolean(powerTost && powerTost.comparisons.length > 0);
  const hasMeaningfulRliable = Boolean(
    rliable &&
      rliable.methods.length >= 2 &&
      (rliable.benchmarks.length >= 2 ||
        rliable.methods.some((m) => m.totalRuns >= 2)),
  );
  if (!hasTostTable && !hasMeaningfulRliable) return null;

  return (
    <section className="space-y-3 rounded-md border border-border bg-card p-3.5">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="text-13 font-semibold text-foreground tracking-tight">
            Statistical Equivalence &amp; Power
          </h3>
          {hasTostTable && powerTost && (
            <Badge
              variant="outline"
              className="h-5 bg-muted/40 font-mono text-11 font-normal text-muted-foreground tabular-nums"
            >
              {`80% power: ≥ ${powerTost.power.recommendedSeedsPerGroup} seeds/group`}
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2">
          {hasTostTable && (
            <Tabs
              value={String(marginPct)}
              onValueChange={(val) => setMarginPct(Number(val))}
            >
              <TabsList aria-label="TOST equivalence margin" className="h-7 p-0.5 rounded-md">
                {MARGIN_OPTIONS.map((opt) => (
                  <TabsTrigger
                    key={opt.label}
                    value={String(opt.pct)}
                    className="h-6 px-2 font-mono text-11 rounded-sm shadow-none cursor-pointer"
                  >
                    {opt.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          )}

          {metricKeys.length > 1 && (
            <Select value={activeMetric} onValueChange={setSelectedMetric}>
              <SelectTrigger
                size="sm"
                aria-label="Select metric for statistical equivalence"
                className="data-[size=sm]:h-7 w-44 font-mono text-11 bg-background border-border rounded-md cursor-pointer"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent
                position="popper"
                className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
              >
                {metricKeys.map((k) => (
                  <SelectItem key={k} value={k} className="font-mono text-11 py-1 px-2">
                    {k}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      {powerTost && powerTost.comparisons.length > 0 && (
        <div className="overflow-x-auto rounded-md border border-border bg-background">
          <table className="w-full border-collapse text-left text-12">
            <thead className="border-b border-border bg-muted/40 text-11 text-muted-foreground select-none">
              <tr className="h-8">
                <th className="px-3 font-medium">
                  Method vs. {powerTost.baselineLabel ?? 'Baseline'}
                </th>
                <th className="px-3 font-medium text-right">Seeds</th>
                <th className="px-3 font-medium text-right">TOST 90% CI</th>
                <th className="px-3 font-medium text-right">p (TOST)</th>
                <th className="px-3 font-medium text-right">Equivalence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60 font-mono text-11 tabular-nums">
              {powerTost.comparisons.map((cmp) => (
                <tr key={cmp.candidateLabel} className="h-8 hover:bg-muted">
                  <td
                    title={cmp.candidateLabel}
                    className="px-3 font-sans text-12 font-medium text-foreground truncate max-w-[220px]"
                  >
                    {cmp.candidateLabel}
                  </td>
                  <td className="px-3 text-right text-muted-foreground">
                    {`${cmp.candidateSeeds} vs ${cmp.baselineSeeds}`}
                  </td>
                  <td className="px-3 text-right text-foreground">
                    {cmp.tost
                      ? `[${cmp.tost.ci90Low.toFixed(4)}, ${cmp.tost.ci90High.toFixed(4)}]`
                      : 'Requires ≥ 3 seeds'}
                  </td>
                  <td className="px-3 text-right text-foreground">
                    {cmp.tost ? cmp.tost.pTost.toFixed(4) : '—'}
                  </td>
                  <td className="px-3 text-right font-sans text-12">
                    {cmp.tost ? (
                      <span
                        className={
                          cmp.tost.isEquivalent
                            ? 'text-success font-medium'
                            : 'text-muted-foreground'
                        }
                      >
                        {cmp.tost.isEquivalent ? 'Equivalent' : 'Not equivalent'}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">Underpowered</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {hasMeaningfulRliable && rliable && (
        <div className="grid grid-cols-1 lg:grid-cols-[1.3fr_1fr] gap-3 items-start">
          <div className="overflow-x-auto rounded-md border border-border bg-background">
            <table className="w-full border-collapse text-left text-12">
              <thead className="border-b border-border bg-muted/40 text-11 text-muted-foreground select-none">
                <tr className="h-8">
                  <th className="px-3 font-medium">
                    {`Aggregate (${rliable.benchmarks.length} task${rliable.benchmarks.length === 1 ? '' : 's'})`}
                  </th>
                  <th className="px-3 font-medium text-right">IQM [95% CI]</th>
                  <th className="px-3 font-medium text-right">Opt. Gap</th>
                  <th className="px-3 font-medium text-right">
                    {activeDir === 'minimize' ? 'P(X < Base)' : 'P(X > Base)'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 font-mono text-11 tabular-nums">
                {rliable.methods.map((m) => (
                  <tr key={m.methodName} className="h-8 hover:bg-muted">
                    <td
                      title={m.methodName}
                      className="px-3 font-sans text-12 font-medium text-foreground truncate max-w-[200px]"
                    >
                      {m.methodName}
                    </td>
                    <td className="px-3 text-right text-foreground">
                      {`${m.iqm.toFixed(3)} [${m.iqmCi95Low.toFixed(3)}, ${m.iqmCi95High.toFixed(3)}]`}
                    </td>
                    <td className="px-3 text-right text-muted-foreground">
                      {m.optimalityGap.toFixed(3)}
                    </td>
                    <td className="px-3 text-right text-foreground">
                      {`${(m.probabilityOfImprovementVsBaseline * 100).toFixed(1)}%`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {profileData.length > 0 && (
            <div className="min-w-0 rounded-md border border-border bg-background p-3 space-y-2">
              <div className="text-12 font-medium text-foreground">
                Performance Profile P(Score ≥ τ)
              </div>
              <ChartContainer config={profileConfig} className="h-48 w-full">
                <LineChart
                  data={profileData}
                  margin={{ top: 6, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="2 4"
                    stroke="var(--border)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="tau"
                    type="number"
                    tick={{ fontSize: 10, fill: 'var(--muted-foreground)' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    domain={[0, 1]}
                    width={42}
                    tick={{ fontSize: 10, fill: 'var(--muted-foreground)' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <ChartTooltip
                    cursor={{ stroke: 'var(--border)', strokeWidth: 1 }}
                    content={
                      <ChartTooltipContent
                        labelFormatter={(lbl) => `τ = ${lbl}`}
                      />
                    }
                  />
                  {displayedMethods.map((m, idx) => (
                    <Line
                      key={m.methodName}
                      type="stepAfter"
                      dataKey={`m_${idx}`}
                      name={m.methodName}
                      stroke={`var(--color-m_${idx})`}
                      strokeWidth={1.6}
                      dot={false}
                      isAnimationActive={false}
                    />
                  ))}
                </LineChart>
              </ChartContainer>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
