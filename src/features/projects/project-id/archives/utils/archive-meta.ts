import type React from 'react';
import {
  UrgentPriorityBoxIcon,
  HighPriorityBoxIcon,
  MediumPriorityBoxIcon,
  LowPriorityBoxIcon,
  NonePriorityBoxIcon,
} from '@/shared/components/icons';

export const STATE_GROUP_LABELS: Record<string, string> = {
  backlog: 'Backlog',
  unstarted: 'Todo',
  todo: 'Todo',
  started: 'In Progress',
  in_progress: 'In Progress',
  completed: 'Done',
  done: 'Done',
  cancelled: 'Cancelled',
};

export const PRIORITY_META: Record<
  string,
  { label: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  urgent: { label: 'Urgent', Icon: UrgentPriorityBoxIcon },
  high: { label: 'High', Icon: HighPriorityBoxIcon },
  medium: { label: 'Medium', Icon: MediumPriorityBoxIcon },
  low: { label: 'Low', Icon: LowPriorityBoxIcon },
  none: { label: 'None', Icon: NonePriorityBoxIcon },
};

export function formatShortDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
