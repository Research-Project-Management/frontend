import {
  formatMetricValue,
  formatShortDate,
} from '../../../domain/format.domain';
import { filterSweeps } from '../domain/sweep.domain';
import type { SweepMethod } from '../types/sweep.types';

export { formatMetricValue, formatShortDate, filterSweeps };

export const SWEEP_METHOD_LABELS: Record<SweepMethod, string> = {
  bayesian: 'Bayesian',
  grid: 'Grid Search',
  random: 'Random Search',
  manual: 'Manual',
};
