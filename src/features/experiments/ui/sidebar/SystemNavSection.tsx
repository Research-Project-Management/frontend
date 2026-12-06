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

interface SystemNavSectionProps {
  onItemSelected?: () => void;
}

interface NavRowConfig {
  id: ExperimentsViewId;
  label: string;
  icon: LucideIcon;
}

const SYSTEM_NAV_ITEMS: readonly NavRowConfig[] = [
  { id: 'starred', label: 'Starred Runs', icon: Star },
  { id: 'benchmarks', label: 'Benchmarks', icon: Award },
  { id: 'compare-runs', label: 'Compare Runs', icon: GitCompare },
  { id: 'sweeps', label: 'Sweeps', icon: Sliders },
  { id: 'artifacts', label: 'Artifacts', icon: Database },
  { id: 'protocols', label: 'Protocols', icon: ClipboardCheck },
  { id: 'capsules', label: 'Capsules', icon: Box },
  { id: 'tokens', label: 'SDK Tokens', icon: KeyRound },
  { id: 'trash', label: 'Trash', icon: Trash2 },
];

export function SystemNavSection({ onItemSelected }: SystemNavSectionProps) {
  const activeView = useExperimentsUIStore((s) => s.activeView);
  const setActiveView = useExperimentsUIStore((s) => s.setActiveView);
  const setSelectedGroupId = useExperimentsUIStore((s) => s.setSelectedGroupId);

  const navigate = (view: ExperimentsViewId) => {
    setSelectedGroupId(null);
    setActiveView(view);
    onItemSelected?.();
  };

  return (
    <div className="flex flex-col gap-0.5 w-full">
      {SYSTEM_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = activeView === item.id;

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => navigate(item.id)}
            className={cn(
              'relative flex h-8 w-full items-center gap-2.5 rounded-md pl-6 pr-2.5 text-13 leading-5 outline-none select-none cursor-pointer text-left focus-visible:ring-1 focus-visible:ring-primary',
              isActive
                ? 'bg-muted text-foreground font-medium'
                : 'text-foreground hover:bg-muted font-normal',
            )}
          >
            <Icon className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
            <span className="min-w-0 flex-1 truncate tracking-tight text-foreground">
              {item.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
