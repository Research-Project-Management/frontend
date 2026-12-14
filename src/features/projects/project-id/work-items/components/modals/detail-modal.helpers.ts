import type { Item, ProjectMember, Relation } from '@/features/projects/project-id/work-items/types/item.types';

export function autoResizeTextarea(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = 'auto';
  if (el.scrollHeight > 0) {
    el.style.height = `${el.scrollHeight}px`;
  }
}

export function resolveCardAssigneeIds(card: Partial<Item> | null | undefined): string[] {
  if (!card) return [];
  if (Array.isArray(card.assigneeIds) && card.assigneeIds.length > 0) {
    return card.assigneeIds;
  }
  if (Array.isArray(card.assignees) && card.assignees.length > 0) {
    return card.assignees
      .map((a: { id?: string }) => a.id)
      .filter((id): id is string => Boolean(id));
  }
  if (card.assigneeId) return [card.assigneeId];
  if (card.assignee?.id) return [card.assignee.id];
  return [];
}

export interface ResolvedMember {
  id?: string;
  name?: string | null;
  email?: string | null;
  avatar?: string | null;
  image?: string | null;
}

export function resolveAssignedMembers(
  assigneeIds: string[],
  members: ProjectMember[],
  card: Partial<Item> | null | undefined,
): ResolvedMember[] {
  if (assigneeIds.length === 0) return [];
  const byId = new Map<string, ResolvedMember>();
  for (const m of members) {
    const candidate = m as {
      id?: string;
      userId?: string;
      name?: string | null;
      email?: string | null;
      avatar?: string | null;
      image?: string | null;
      user?: {
        id?: string;
        name?: string | null;
        email?: string | null;
        avatar?: string | null;
        image?: string | null;
      };
    };
    const resolved: ResolvedMember = {
      id: candidate.userId || candidate.user?.id || candidate.id,
      name: candidate.name ?? candidate.user?.name ?? null,
      email: candidate.email ?? candidate.user?.email ?? null,
      avatar:
        candidate.avatar ?? candidate.user?.avatar ?? candidate.image ?? candidate.user?.image ?? null,
      image: candidate.image ?? candidate.user?.image ?? null,
    };
    if (candidate.id) byId.set(candidate.id, resolved);
    if (candidate.userId) byId.set(candidate.userId, resolved);
    if (candidate.user?.id) byId.set(candidate.user.id, resolved);
  }
  if (Array.isArray(card?.assignees)) {
    for (const a of card.assignees) {
      if (a?.id && !byId.has(a.id)) byId.set(a.id, a);
    }
  }
  if (
    card?.assignee &&
    typeof card.assignee === 'object' &&
    card.assignee.id &&
    !byId.has(card.assignee.id)
  ) {
    byId.set(card.assignee.id, card.assignee);
  }
  return assigneeIds
    .map((id) => byId.get(id))
    .filter((m): m is ResolvedMember => Boolean(m));
}

export function mapRelationsResponse(fetchedRelationsData: unknown): Relation[] {
  const rawList: Relation[] = Array.isArray(fetchedRelationsData)
    ? fetchedRelationsData
    : Array.isArray((fetchedRelationsData as { relations?: Relation[] }).relations)
      ? (fetchedRelationsData as { relations: Relation[] }).relations
      : [];
  return rawList.map((r: Relation) => ({
    id: r.id,
    type: r.type,
    targetId: r.targetWorkItemId || r.targetId || r.targetWorkItem?.id,
    targetWorkItemId: r.targetWorkItemId || r.targetWorkItem?.id,
    targetTitle: r.targetWorkItem?.title || r.targetTitle,
    targetIdentifier: r.targetWorkItem?.identifier || r.targetIdentifier,
  }));
}

export interface ResolvedLabelEntry {
  id: string;
  name: string;
  color?: string | null;
}

export function resolveLabelsFromData(
  projectLabelsData: unknown,
  labels: Array<string | { id?: string; name?: string; color?: string | null }>,
): ResolvedLabelEntry[] {
  const list = Array.isArray(projectLabelsData)
    ? (projectLabelsData as ResolvedLabelEntry[])
    : ((projectLabelsData as { labels?: ResolvedLabelEntry[] } | undefined)?.labels ?? []);
  const byId = new Map(list.map((l) => [l.id, l]));
  return labels
    .map((entry) => {
      if (typeof entry === 'string') return byId.get(entry) ?? null;
      return entry?.id ? (byId.get(entry.id) ?? entry) : null;
    })
    .filter((l): l is ResolvedLabelEntry => Boolean(l && l.name));
}
