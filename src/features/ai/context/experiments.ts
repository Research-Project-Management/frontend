import { useExperimentsUIStore } from '@/features/experiments/core/store/ui.store';
import type { ExperimentsTurnContext } from '../types/context';

export interface ExperimentsSuggestionItem {
  id: string;
  text: string;
  prompt: string;
}

export const EXPERIMENTS_COMPANION_SUGGESTIONS: readonly ExperimentsSuggestionItem[] = [
  {
    id: 'exp-1',
    text: 'Compare selected runs using Welford multi-seed stats, ablation deltas, and Pareto frontier',
    prompt:
      'Compare the active experiment runs using Welford multi-seed statistics, single-factor ablation deltas vs baseline, and multi-objective Pareto frontier',
  },
  {
    id: 'exp-2',
    text: 'Identify top hyperparameter correlations and suggest the next sweep configuration',
    prompt:
      'Analyze hyperparameter sweeps and recent runs in this space to identify parameter importance and suggest the next trial configuration',
  },
  {
    id: 'exp-3',
    text: 'Audit artifact lineage, protocols, and reproducibility capsule completeness',
    prompt:
      'Audit versioned experiment artifacts, protocols, and reproducibility capsules in this space and flag any missing lineage',
  },
  {
    id: 'exp-4',
    text: 'Draft an academic Results & Ablation section from the latest benchmark runs',
    prompt:
      'Summarize the latest baseline and SOTA experiment runs into a concise LaTeX Results & Ablation subsection',
  },
];

export function isExperimentsPathname(pathname?: string | null): boolean {
  if (!pathname) return false;
  return (
    pathname === '/experiments' ||
    pathname.startsWith('/experiments/') ||
    /^\/projects\/[^/]+\/experiments(\/|$)/.test(pathname)
  );
}

export function readActiveExperimentsTurnContext(
  pathname?: string | null,
  spaceId?: string | null,
): ExperimentsTurnContext | undefined {
  if (!isExperimentsPathname(pathname)) return undefined;
  const ui = useExperimentsUIStore.getState();
  const rawIds =
    ui.activeView === 'compare-runs' && ui.compareRunIds.length > 0
      ? ui.compareRunIds
      : Array.from(ui.selectedRunIds);
  const selectedIds = rawIds.slice(0, 20);
  const isProjectRoute = Boolean(pathname && /^\/projects\/[^/]+\/experiments(\/|$)/.test(pathname));
  return {
    scope: isProjectRoute || Boolean(spaceId?.trim()) ? 'project' : 'personal',
    active_view: ui.activeView,
    ...(ui.selectedGroupId ? { selected_group_id: ui.selectedGroupId } : {}),
    ...(ui.activeRunId ? { active_run_id: ui.activeRunId } : {}),
    ...(selectedIds.length > 0 ? { selected_run_ids: selectedIds } : {}),
  };
}
