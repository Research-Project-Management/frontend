import type React from 'react';
import {
  NonePriorityBoxIcon,
  LowPriorityBoxIcon,
  MediumPriorityBoxIcon,
  HighPriorityBoxIcon,
  UrgentPriorityBoxIcon,
} from '@/shared/components/icons';
import type { ProjectPriority } from '../../types/project.types';

export const DEFAULT_COVER =
  'https://images.unsplash.com/photo-1557682250-33bd709cbe85?w=1200&auto=format&fit=crop&q=80';

export const PROJECT_PRIORITY_OPTIONS: Array<{
  value: ProjectPriority;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: 'none', label: 'None', icon: NonePriorityBoxIcon },
  { value: 'low', label: 'Low', icon: LowPriorityBoxIcon },
  { value: 'medium', label: 'Medium', icon: MediumPriorityBoxIcon },
  { value: 'high', label: 'High', icon: HighPriorityBoxIcon },
  { value: 'urgent', label: 'Urgent', icon: UrgentPriorityBoxIcon },
];

export interface ProjectModuleOption {
  id: string;
  title: string;
  desc: string;
  defaultOn?: boolean;
}

export const PROJECT_MODULE_OPTIONS: ProjectModuleOption[] = [
  {
    id: 'work-items',
    title: 'Enable work items',
    desc: 'Organize work into issues, sub-items, and track progress with Kanban, Table, and Calendar views.',
    defaultOn: true,
  },
  {
    id: 'pages',
    title: 'Enable writing',
    desc: 'Create and edit research notes, collaborative LaTeX documents, and live PDF previews.',
    defaultOn: true,
  },
  {
    id: 'chat',
    title: 'Enable project chat',
    desc: 'Real-time discussion channels for project collaborators.',
    defaultOn: true,
  },
];

export function toLocalDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  if (year && month && day) {
    return new Date(year, month - 1, day);
  }
  return new Date(dateStr);
}

export function formatDateLabel(dateStr: string | null | undefined, fallback: string): string {
  if (!dateStr) return fallback;
  const d = parseLocalDate(dateStr);
  if (Number.isNaN(d.getTime())) return fallback;
  try {
    return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(d);
  } catch (_err) {
    /* fallback when Intl date formatting fails */
    return fallback;
  }
}

export function generateIdentifier(name: string): string {
  const normalized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
  const trimmed = normalized.trim();
  if (!trimmed) return '';
  const words = trimmed.split(/\s+/).filter(Boolean);
  let raw = '';
  if (words.length === 1) {
    raw = words[0].slice(0, 4).toUpperCase();
  } else {
    raw = words
      .slice(0, 4)
      .map((w) => w[0])
      .join('')
      .toUpperCase();
  }
  return raw.replace(/[^A-Z0-9_-]/g, '').slice(0, 10);
}
