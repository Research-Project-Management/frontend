import { useExperimentsUIStore } from '@/features/experiments/core/store/ui.store';
import {
  isExperimentsPathname as isCanonicalExperimentsPathname,
  isProjectExperimentsPathname,
} from '@/shared/lib/experiments-routes';
import type { ExperimentsTurnContext } from '../types/context';
import { isProjectSpaceId } from '@/shared/lib/space-scope';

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
  return Boolean(
    pathname &&
      (isCanonicalExperimentsPathname(pathname) || pathname.startsWith('/experiments/')),
  );
}

const CATALOG_VIEWS = new Set(['all-runs', 'starred', 'benchmarks', 'trash']);

export function readActiveExperimentsTurnContext(
  pathname?: string | null,
  spaceId?: string | null,
): ExperimentsTurnContext | undefined {
  if (!isExperimentsPathname(pathname)) return undefined;
  const ui = useExperimentsUIStore.getState();
  const isCatalogView = CATALOG_VIEWS.has(ui.activeView);
  const rawIds =
    ui.activeView === 'compare-runs'
      ? ui.compareRunIds
      : isCatalogView
        ? Array.from(ui.selectedRunIds)
        : [];
  const selectedIds = rawIds.slice(0, 20);
  const isProjectRoute = isProjectExperimentsPathname(pathname);
  const cleanSpaceId = spaceId?.trim();
  const isProjectScope = isProjectRoute || isProjectSpaceId(cleanSpaceId);
  return {
    scope: isProjectScope ? 'project' : 'personal',
    active_view: ui.activeView,
    ...(isCatalogView && ui.selectedGroupId ? { selected_group_id: ui.selectedGroupId } : {}),
    ...(isCatalogView && ui.activeRunId ? { active_run_id: ui.activeRunId } : {}),
    ...(selectedIds.length > 0 ? { selected_run_ids: selectedIds } : {}),
  };
}
