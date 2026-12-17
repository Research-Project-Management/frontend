'use client';

import React, { useState } from 'react';
import {
  Award,
  Box,
  ChevronDown,
  ChevronRight,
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
import {
  persistSidebarAdvancedOpen,
  readSidebarAdvancedOpen,
} from '../../core/coordinator/workspace.coordinator';
import { useExperimentsUIStore } from '../../core/store/ui.store';
import type { ExperimentsViewId } from '../../types/common.types';

import { Button } from '@/shared/components/ui/button';
interface SystemNavSectionProps {
  onItemSelected?: () => void;
}

interface NavRowConfig {
  id: ExperimentsViewId;
  label: string;
  icon: LucideIcon;
}

const CORE_RUNS_ITEMS: readonly NavRowConfig[] = [
  { id: 'starred', label: 'Starred Runs', icon: Star },
  { id: 'benchmarks', label: 'Benchmarks', icon: Award },
  { id: 'compare-runs', label: 'Compare Runs', icon: GitCompare },
];

const ADVANCED_ITEMS: readonly NavRowConfig[] = [
  { id: 'sweeps', label: 'Sweeps', icon: Sliders },
  { id: 'artifacts', label: 'Artifacts', icon: Database },
  { id: 'protocols', label: 'Protocols', icon: ClipboardCheck },
  { id: 'capsules', label: 'Capsules', icon: Box },
];

const ADVANCED_VIEW_IDS = new Set<ExperimentsViewId>(
  ADVANCED_ITEMS.map((item) => item.id),
);

const WORKSPACE_ITEMS: readonly NavRowConfig[] = [
  { id: 'tokens', label: 'SDK Tokens', icon: KeyRound },
  { id: 'trash', label: 'Trash', icon: Trash2 },
];

export function SystemNavSection({ onItemSelected }: SystemNavSectionProps) {
  const activeView = useExperimentsUIStore((s) => s.activeView);
  const setActiveView = useExperimentsUIStore((s) => s.setActiveView);
  const setSelectedGroupId = useExperimentsUIStore((s) => s.setSelectedGroupId);

  const [prevView, setPrevView] = useState(activeView);
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(
    () => ADVANCED_VIEW_IDS.has(activeView) || readSidebarAdvancedOpen(),
  );

  if (activeView !== prevView) {
    setPrevView(activeView);
    if (ADVANCED_VIEW_IDS.has(activeView) && !isAdvancedOpen) {
      setIsAdvancedOpen(true);
    }
  }

  const toggleAdvanced = () => {
    const next = !isAdvancedOpen;
    setIsAdvancedOpen(next);
    persistSidebarAdvancedOpen(next);
  };

  const navigate = (view: ExperimentsViewId) => {
    setSelectedGroupId(null);
    setActiveView(view);
    onItemSelected?.();
  };

  const renderNavRow = (item: NavRowConfig) => {
    const Icon = item.icon;
    const isActive = activeView === item.id;

    return (
      <Button variant="ghost"
        key={item.id}
        type="button"
        onClick={() => navigate(item.id)}
        className={cn(
          'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit justify-start has-[>svg]:px-2.5', 'relative flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-13 leading-5 outline-none select-none cursor-pointer text-left focus-visible:ring-1 focus-visible:ring-primary',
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
  };

  return (
    <div className="flex flex-col gap-0.5 w-full">
      {CORE_RUNS_ITEMS.map(renderNavRow)}

      <div className="flex flex-col gap-0.5 w-full">
        <Button variant="ghost"
          type="button"
          aria-expanded={isAdvancedOpen}
          onClick={toggleAdvanced}
          className="flex h-7 w-full items-center justify-between rounded-md px-2.5 text-11 font-medium text-muted-foreground hover:bg-muted hover:text-foreground outline-none select-none cursor-pointer focus-visible:ring-1 focus-visible:ring-primary py-0 has-[>svg]:px-2.5 gap-0 whitespace-normal"
        >
          <span>Advanced</span>
          {isAdvancedOpen ? (
            <ChevronDown className="size-3.5 shrink-0" strokeWidth={1.5} />
          ) : (
            <ChevronRight className="size-3.5 shrink-0" strokeWidth={1.5} />
          )}
        </Button>
        {isAdvancedOpen && ADVANCED_ITEMS.map(renderNavRow)}
      </div>

      {WORKSPACE_ITEMS.map(renderNavRow)}
    </div>
  );
}
