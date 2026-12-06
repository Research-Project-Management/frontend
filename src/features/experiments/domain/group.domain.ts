import type { ExperimentItem } from '../types/group.types';

export function filterGroups(
  groups: readonly ExperimentItem[],
  query: string,
): ExperimentItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...groups];
  return groups.filter(
    (g) =>
      g.name.toLowerCase().includes(q) ||
      (g.hypothesis?.toLowerCase().includes(q) ?? false),
  );
}

export function deriveGroupCode(
  name: string,
  existingGroups: readonly ExperimentItem[],
): string {
  const existingCodes = new Set(existingGroups.map((g) => g.code.toUpperCase()));
  const stem = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 12) || 'GROUP';

  if (!existingCodes.has(stem)) return stem;

  let suffix = 2;
  while (existingCodes.has(`${stem}-${suffix}`)) {
    suffix++;
  }
  return `${stem}-${suffix}`;
}
