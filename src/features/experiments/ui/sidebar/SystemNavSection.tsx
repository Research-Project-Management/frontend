'use client';

import React from 'react';
import {
  Award,
  Box,
  ClipboardCheck,
  Database,
  GitCompare,
  KeyRound,
  Sliders,
  Star,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { useExperimentsUIStore } from '../../core/store/ui.store';
import type { ExperimentsViewId } from '../../types/common.types';
import { Button } from '@/shared/components/ui/button';

export interface NavRowConfig {
  id: ExperimentsViewId;
  label: string;
  icon: LucideIcon;
  defaultVisible: boolean;
}

export const SIDEBAR_FEATURE_ITEMS: readonly NavRowConfig[] = [
  { id: 'starred', label: 'Starred Runs', icon: Star, defaultVisible: true },
  { id: 'benchmarks', label: 'Benchmarks', icon: Award, defaultVisible: true },
  { id: 'compare-runs', label: 'Compare Runs', icon: GitCompare, defaultVisible: true },
  { id: 'sweeps', label: 'Sweeps', icon: Sliders, defaultVisible: false },
  { id: 'artifacts', label: 'Artifacts', icon: Database, defaultVisible: false },
  { id: 'protocols', label: 'Protocols', icon: ClipboardCheck, defaultVisible: false },
  { id: 'capsules', label: 'Capsules', icon: Box, defaultVisible: false },
  { id: 'tokens', label: 'SDK Tokens', icon: KeyRound, defaultVisible: true },
  { id: 'trash', label: 'Trash', icon: Trash2, defaultVisible: true },
];

export function buildDefaultVisibleFeatures(): Record<string, boolean> {
  return Object.fromEntries(
    SIDEBAR_FEATURE_ITEMS.map((item) => [item.id, item.defaultVisible]),
  );
}

interface SystemNavSectionProps {
  visibleFeatures: Record<string, boolean>;
  onItemSelected?: () => void;
}

export function SystemNavSection({
  visibleFeatures,
  onItemSelected,
}: SystemNavSectionProps) {
  const activeView = useExperimentsUIStore((s) => s.activeView);
  const setActiveView = useExperimentsUIStore((s) => s.setActiveView);
  const setSelectedGroupId = useExperimentsUIStore((s) => s.setSelectedGroupId);

  const navigate = (view: ExperimentsViewId) => {
    setSelectedGroupId(null);
    setActiveView(view);
    onItemSelected?.();
  };

  const itemsToRender = SIDEBAR_FEATURE_ITEMS.filter(
    (item) => visibleFeatures[item.id] !== false || activeView === item.id,
  );

  if (itemsToRender.length === 0) return null;

  return (
    <div className="flex flex-col gap-0.5 w-full">
      {itemsToRender.map((item) => {
        const Icon = item.icon;
        const isActive = activeView === item.id;

        return (
          <Button
            variant="ghost"
            key={item.id}
            type="button"
            onClick={() => navigate(item.id)}
            className={cn(
              'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit justify-start has-[>svg]:px-2.5',
              'relative flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-13 leading-5 outline-none select-none cursor-pointer text-left focus-visible:ring-1 focus-visible:ring-primary',
              isActive
                ? 'bg-muted text-foreground font-medium'
                : 'text-foreground hover:bg-muted font-normal',
            )}
          >
            <Icon className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
            <span className="min-w-0 flex-1 truncate tracking-tight text-foreground">
              {item.label}
            </span>
          </Button>
        );
      })}
    </div>
  );
}
