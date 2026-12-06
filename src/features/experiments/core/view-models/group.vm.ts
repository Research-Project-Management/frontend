import { deriveGroupCode, filterGroups } from '../../domain/group.domain';
import type { ExperimentsViewId } from '../../types/common.types';
import type { ExperimentItem } from '../../types/group.types';

export { filterGroups, deriveGroupCode };

export interface ViewHeaderMeta {
  title: string;
  searchPlaceholder: string;
  isRunsCatalog: boolean;
}

const VIEW_META_MAP: Record<ExperimentsViewId, ViewHeaderMeta> = {
  'all-runs': {
    title: 'All Runs',
    searchPlaceholder: 'Search runs, branches, devices...',
    isRunsCatalog: true,
  },
  starred: {
    title: 'Starred Runs',
    searchPlaceholder: 'Search starred runs...',
    isRunsCatalog: true,
  },
  benchmarks: {
    title: 'Benchmarks',
    searchPlaceholder: 'Search benchmark runs...',
    isRunsCatalog: true,
  },
  'compare-runs': {
    title: 'Compare Runs',
    searchPlaceholder: 'Filter metrics or parameters...',
    isRunsCatalog: false,
  },
  sweeps: {
    title: 'Sweeps',
    searchPlaceholder: 'Search sweeps, objectives...',
    isRunsCatalog: false,
  },
  artifacts: {
    title: 'Artifacts',
    searchPlaceholder: 'Search datasets, checkpoints, hashes...',
    isRunsCatalog: false,
  },
  protocols: {
    title: 'Protocols',
    searchPlaceholder: 'Search protocols, steps...',
    isRunsCatalog: false,
  },
  capsules: {
    title: 'Capsules',
    searchPlaceholder: 'Search capsules, images, commits...',
    isRunsCatalog: false,
  },
  tokens: {
    title: 'SDK Tokens',
    searchPlaceholder: 'Search SDK tokens...',
    isRunsCatalog: false,
  },
  trash: {
    title: 'Trash',
    searchPlaceholder: 'Search deleted runs...',
    isRunsCatalog: true,
  },
};

export function getViewHeaderMeta(
  view: ExperimentsViewId,
  activeGroup?: ExperimentItem | null,
): ViewHeaderMeta {
  if (activeGroup && view === 'all-runs') {
    return {
      title: activeGroup.name,
      searchPlaceholder: `Search in ${activeGroup.name}...`,
      isRunsCatalog: true,
    };
  }
  return VIEW_META_MAP[view];
}
