import type { Column, State, StateGroup, Item } from "@/features/projects/project-id/work-items/types/item.types";
import { STATE_GROUPS } from "@/features/projects/project-id/work-items/types/item.types";
import { parseDateOnly } from "./cpm";
import { resolveColumnId, resolveStateId, resolveStateTitle, inferStateGroup } from "./item-state";

export const ItemHelpers = {
  getInitials: (name?: string): string => {
    if (!name?.trim()) return "U";
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0]?.slice(0, 2).toUpperCase() || "U";
    return `${parts[0]?.[0] || ""}${parts[parts.length - 1]?.[0] || ""}`.toUpperCase();
  },

  formatActivityTime: (dateStr?: string): string => {
    if (!dateStr) return "Just now";
    const targetDate = new Date(dateStr);
    if (Number.isNaN(targetDate.getTime())) return "Just now";
    const diff = Math.floor((Date.now() - targetDate.getTime()) / 1000);
    if (diff < 60) return "Just now";
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    const day = targetDate.getDate();
    const month = targetDate.toLocaleDateString("en-US", { month: "short" });
    const year = targetDate.getFullYear();
    const currentYear = new Date().getFullYear();
    if (year === currentYear) {
      return `${month} ${day}`;
    }
    return `${month} ${day}, ${year}`;
  },

  formatDate: (val?: string | null | Date): string => {
    if (!val) return "";
    let targetDate: Date | null = null;
    if (val instanceof Date) {
      targetDate = val;
    } else if (typeof val === "string") {
      targetDate = parseDateOnly(val) || new Date(val);
    }
    if (!targetDate || Number.isNaN(targetDate.getTime())) return "";
    const day = String(targetDate.getDate()).padStart(2, "0");
    const month = String(targetDate.getMonth() + 1).padStart(2, "0");
    const year = targetDate.getFullYear();
    const currentYear = new Date().getFullYear();
    if (year === currentYear) {
      return `${day}/${month}`;
    }
    return `${day}/${month}/${year}`;
  },

  toBranchSlug: (title?: string | null, identifier?: string | null): string => {
    let clean = (title || 'task').trim();
    if (identifier) {
      const escapedId = identifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      clean = clean.replace(new RegExp(`^\\[?${escapedId}\\]?\\s*[:-]?\\s*`, 'i'), '');
    }
    return (
      clean
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'd')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'task'
    );
  },

  formatGitBranch: (item: { title?: string | null; identifier?: string | null }): string => {
    const slug = ItemHelpers.toBranchSlug(item.title, item.identifier);
    return item.identifier ? `${item.identifier.toLowerCase()}-${slug}` : `feature/${slug}`;
  },

  resolveIdentifier: (
    item?: { identifier?: string | null; sequenceNumber?: number | null; id?: string | null } | null,
    fallbackPrefix = 'FLUX'
  ): string => {
    if (!item) return '';
    if (item.identifier?.trim()) return item.identifier.trim();
    const prefix = (fallbackPrefix || 'FLUX').toUpperCase();
    if (typeof item.sequenceNumber === 'number' && !isNaN(item.sequenceNumber)) {
      return `${prefix}-${item.sequenceNumber}`;
    }
    if (item.id?.trim()) {
      return `${prefix}-${item.id.trim().slice(0, 4).toUpperCase()}`;
    }
    return '';
  },

  formatDateRange: (
    startDate?: string | null | Date,
    dueDate?: string | null | Date
  ): string => {
    // If only start date is present, do not display; only display when due date exists
    if (!dueDate) return "";

    const formattedDue = ItemHelpers.formatDate(dueDate);
    if (!formattedDue) return "";

    // If no start date: display only due date
    if (!startDate) return formattedDue;

    const formattedStart = ItemHelpers.formatDate(startDate);
    // If both start and due date exist and differ: combine into range
    if (formattedStart && formattedStart !== formattedDue) {
      return `${formattedStart} - ${formattedDue}`;
    }

    return formattedDue;
  },

  checkOverdue: (val?: string | null): boolean => {
    if (!val) return false;
    const targetDate = new Date(val);
    if (Number.isNaN(targetDate.getTime())) return false;
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    return targetDate.getTime() < now.getTime();
  },

  uniqueLabels: (list?: (string | { id?: string; name?: string; color?: string; [key: string]: unknown })[]): string[] => {
    if (!list) return [];
    return Array.from(
      new Set(
        list
          .map((item) => (typeof item === 'string' ? item : (item.id || item.name || '')))
          .filter(Boolean),
      ),
    );
  },

  countAttachments: (attachments: unknown): number => {
    if (!attachments) return 0;
    if (Array.isArray(attachments)) return attachments.length;
    if (typeof attachments === "object") {
      const att = attachments as Record<string, unknown>;
      const pages = Array.isArray(att.pages) ? att.pages.length : 0;
      const papers = Array.isArray(att.papers) ? att.papers.length : 0;
      const files = Array.isArray(att.files) ? att.files.length : 0;
      const links = Array.isArray(att.links) ? att.links.length : 0;
      return pages + papers + files + links;
    }
    return 0;
  },

  resolveAssignee: (
    item: { assignee?: { id?: string; name?: string | null; avatar?: string | null } | null; assigneeId?: string | { id?: string; name?: string | null; avatar?: string | null } | null } | null | undefined
  ): { id: string; name?: string | null; avatar?: string | null } | null => {
    if (!item) return null;
    if (item.assignee && typeof item.assignee === "object" && typeof item.assignee.id === 'string') {
      return { id: item.assignee.id, name: item.assignee.name, avatar: item.assignee.avatar };
    }
    if (typeof item.assigneeId === "object" && item.assigneeId !== null && typeof item.assigneeId.id === 'string') {
      return { id: item.assigneeId.id, name: item.assigneeId.name, avatar: item.assigneeId.avatar };
    }
    return null;
  },

  resolveAssignees: (
    item: {
      assignee?: { id?: string; name?: string | null; avatar?: string | null } | null;
      assigneeId?: string | { id?: string; name?: string | null; avatar?: string | null } | null;
      assignees?: Array<{ id?: string; userId?: string; name?: string | null; avatar?: string | null }>;
      assigneeIds?: string[];
    } | null | undefined,
    members: Array<{ id?: string; userId?: string; name?: string | null; avatar?: string | null; user?: { id?: string; name?: string | null; avatar?: string | null } }> = []
  ): Array<{ id: string; name?: string | null; avatar?: string | null }> => {
    if (!item) return [];

    const memberMap = new Map<string, { id: string; name?: string | null; avatar?: string | null }>();
    for (const m of members) {
      const uId = m.userId || (m.user && m.user.id) || m.id;
      if (uId) {
        memberMap.set(uId, {
          id: uId,
          name: m.name || (m.user && m.user.name) || "Member",
          avatar: m.avatar || (m.user && m.user.avatar) || null,
        });
      }
    }

    const result: Array<{ id: string; name?: string | null; avatar?: string | null }> = [];
    const seenIds = new Set<string>();

    if (Array.isArray(item.assignees) && item.assignees.length > 0) {
      for (const a of item.assignees) {
        const aId = a?.id || a?.userId;
        if (aId && !seenIds.has(aId)) {
          seenIds.add(aId);
          result.push({
            id: aId,
            name: a.name || memberMap.get(aId)?.name || "Member",
            avatar: a.avatar || memberMap.get(aId)?.avatar || null,
          });
        }
      }
    }

    if (Array.isArray(item.assigneeIds) && item.assigneeIds.length > 0) {
      for (const id of item.assigneeIds) {
        if (typeof id === "string" && id && !seenIds.has(id)) {
          seenIds.add(id);
          const found = memberMap.get(id);
          result.push({
            id,
            name: found?.name || "Member",
            avatar: found?.avatar || null,
          });
        }
      }
    }

    const primary = ItemHelpers.resolveAssignee(item);
    if (primary && !seenIds.has(primary.id)) {
      seenIds.add(primary.id);
      result.unshift(primary);
    }

    return result;
  },

  resolveAssigneeId: (
    item: {
      assignee?: { id?: string } | null;
      assigneeId?: string | { id?: string } | null;
      assigneeIds?: string[];
      assignees?: Array<{ id?: string; userId?: string } | string>;
    } | null | undefined
  ): string | undefined => {
    if (!item) return undefined;
    if (typeof item.assigneeId === "string" && item.assigneeId) {
      return item.assigneeId;
    }
    if (item.assignee && typeof item.assignee === "object" && typeof item.assignee.id === 'string') {
      return item.assignee.id;
    }
    if (typeof item.assigneeId === "object" && item.assigneeId !== null && typeof item.assigneeId.id === 'string') {
      return item.assigneeId.id;
    }
    if (Array.isArray(item.assigneeIds) && item.assigneeIds.length > 0 && typeof item.assigneeIds[0] === 'string') {
      return item.assigneeIds[0];
    }
    if (Array.isArray(item.assignees) && item.assignees.length > 0) {
      const first = item.assignees[0];
      if (typeof first === 'string' && first) return first;
      if (first && typeof first === 'object') {
        const uId = first.id || first.userId;
        if (typeof uId === 'string' && uId) return uId;
      }
    }
    return undefined;
  },

  resolveAssigneeIds: (
    item: {
      assignee?: { id?: string } | null;
      assigneeId?: string | { id?: string } | null;
      assigneeIds?: string[];
      assignees?: Array<{ id?: string; userId?: string } | string>;
    } | null | undefined
  ): string[] => {
    if (!item) return [];
    const seen = new Set<string>();
    if (Array.isArray(item.assigneeIds)) {
      for (const id of item.assigneeIds) {
        if (typeof id === 'string' && id) seen.add(id);
      }
    }
    if (Array.isArray(item.assignees)) {
      for (const a of item.assignees) {
        if (typeof a === 'string' && a) seen.add(a);
        else if (a && typeof a === 'object') {
          const uId = a.id || a.userId;
          if (typeof uId === 'string' && uId) seen.add(uId);
        }
      }
    }
    const primary = ItemHelpers.resolveAssigneeId(item);
    if (primary) seen.add(primary);
    return Array.from(seen);
  },

  resolveLabels: (
    item: { labels?: Array<string | { id?: string; name?: string; title?: string; color?: string }> } | null | undefined,
    labelMap?: Map<string, { id: string; name: string; color?: string }>,
  ): Array<{ id: string; name: string; color: string }> => {
    if (!item || !Array.isArray(item.labels) || item.labels.length === 0) return [];
    const nameLookup = new Map<string, { id: string; name: string; color?: string }>();
    if (labelMap) {
      for (const entry of labelMap.values()) {
        if (entry.name) nameLookup.set(entry.name.toLowerCase(), entry);
      }
    }
    const resolved: Array<{ id: string; name: string; color: string }> = [];
    const seen = new Set<string>();
    for (const raw of item.labels) {
      if (!raw) continue;
      if (typeof raw === 'string') {
        const mapped = labelMap?.get(raw) || nameLookup.get(raw.toLowerCase());
        const id = mapped?.id || raw;
        if (seen.has(id)) continue;
        seen.add(id);
        resolved.push({
          id,
          name: mapped?.name || raw,
          color: mapped?.color || '#0969DA',
        });
      } else if (typeof raw === 'object') {
        const rawKey = raw.id || raw.name || raw.title || '';
        if (!rawKey) continue;
        const mapped =
          (raw.id ? labelMap?.get(raw.id) : undefined) ||
          (raw.name ? nameLookup.get(raw.name.toLowerCase()) : undefined) ||
          (raw.title ? nameLookup.get(raw.title.toLowerCase()) : undefined);
        const id = mapped?.id || raw.id || rawKey;
        if (seen.has(id)) continue;
        seen.add(id);
        resolved.push({
          id,
          name: raw.name || raw.title || mapped?.name || id,
          color: raw.color || mapped?.color || '#0969DA',
        });
      }
    }
    return resolved;
  },

  isChildItem: (
    item: { parentId?: string | null; parentItemId?: string | null; parentWorkItemId?: string | null; id?: string } | null | undefined,
  ): boolean => {
    if (!item) return false;
    const pId = item.parentId || item.parentItemId || item.parentWorkItemId;
    return Boolean(pId && pId !== item.id);
  },

  isItemOverdue: (
    item: {
      dueDate?: string | null;
      completed?: boolean;
      columnId?: string | null;
      stateId?: string | null;
      stateGroup?: string | null;
      state?: { id?: string; name?: string; group?: string } | string | null;
    } | null | undefined,
    columns: Column[] = [],
  ): boolean => {
    if (!item?.dueDate) return false;
    if (ItemHelpers.isCompleted(item, columns) || ItemHelpers.isCancelled(item, columns)) {
      return false;
    }
    return ItemHelpers.checkOverdue(item.dueDate);
  },

  createSnapshot: (data: Record<string, unknown>): string =>
    JSON.stringify({
      title: data.title,
      content: data.content,
      priority: data.priority,
      relations: data.relations,
      labels: data.labels,
      startDate: data.startDate,
      dueDate: data.dueDate,
      assigneeId: data.assigneeId,
      columnId: data.columnId,
      attachments: data.attachments,
      timeSpent: data.timeSpent,
    }),

  calculateProgressRollup: (
    subItems: Array<{
      completed?: boolean;
      columnId?: string;
      stateGroup?: string;
      state?: { group?: string } | null;
    }> = []
  ): number => {
    if (!Array.isArray(subItems) || subItems.length === 0) return 0;
    let completed = 0;
    for (const sub of subItems) {
      if (ItemHelpers.isCompleted(sub)) {
        completed++;
      }
    }
    return Math.round((completed / subItems.length) * 100);
  },

  resolveAuthorId: (
    item:
      | {
          authorId?: string | null;
          createdById?: string | null;
          author?: { id?: string | null } | string | null;
          createdBy?: { id?: string | null } | string | null;
        }
      | null
      | undefined
  ): string | undefined => {
    if (!item) return undefined;
    if (typeof item.authorId === "string" && item.authorId) return item.authorId;
    const raw = item as Record<string, unknown>;
    if (typeof raw.createdById === "string" && raw.createdById) return raw.createdById;
    if (typeof item.author === "string" && item.author) return item.author;
    if (item.author && typeof item.author === "object" && typeof item.author.id === "string" && item.author.id) {
      return item.author.id;
    }
    if (typeof item.createdBy === "string" && item.createdBy) return item.createdBy;
    if (
      item.createdBy &&
      typeof item.createdBy === "object" &&
      typeof item.createdBy.id === "string" &&
      item.createdBy.id
    ) {
      return item.createdBy.id;
    }
    return undefined;
  },

  resolveParentId: (
    item:
      | {
          parentId?: string | null;
          parentItemId?: string | null;
          parentWorkItemId?: string | null;
        }
      | null
      | undefined
  ): string | undefined => {
    if (!item) return undefined;
    return item.parentId || item.parentItemId || item.parentWorkItemId || undefined;
  },

  resolveStateGroup: (
    item:
      | {
          completed?: boolean;
          columnId?: string | null;
          stateId?: string | null;
          stateGroup?: string | null;
          state?: { id?: string; name?: string; group?: string } | string | null;
        }
      | null
      | undefined,
    columns: Column[] = []
  ): StateGroup => {
    if (!item) return "unstarted";
    const stateObj = item.state && typeof item.state === "object" ? item.state : null;
    const legacyState = typeof item.state === "string" ? item.state : undefined;
    const colId = item.columnId || item.stateId || stateObj?.id || legacyState || "";
    const matchedCol = columns.find((c) => resolveColumnId(c) === colId);
    const explicitGroup = matchedCol?.group || item.stateGroup || stateObj?.group;
    if (explicitGroup && (STATE_GROUPS as readonly string[]).includes(explicitGroup)) {
      return explicitGroup as StateGroup;
    }
    if (item.completed) return "completed";
    return inferStateGroup(colId, stateObj?.name || matchedCol?.name || matchedCol?.title || colId);
  },

  isCompleted: (
    item:
      | {
          completed?: boolean;
          columnId?: string | null;
          stateId?: string | null;
          stateGroup?: string | null;
          state?: { id?: string; name?: string; group?: string } | string | null;
        }
      | null
      | undefined,
    columns: Column[] = []
  ): boolean => {
    if (!item) return false;
    if (item.completed) return true;
    const group = ItemHelpers.resolveStateGroup(item, columns);
    return group === "completed";
  },

  isCancelled: (
    item:
      | {
          completed?: boolean;
          columnId?: string | null;
          stateId?: string | null;
          stateGroup?: string | null;
          state?: { id?: string; name?: string; group?: string } | string | null;
        }
      | null
      | undefined,
    columns: Column[] = []
  ): boolean => {
    if (!item) return false;
    const group = ItemHelpers.resolveStateGroup(item, columns);
    return group === "cancelled";
  },

  isDueSoon: (dueDate?: string | null, daysThreshold = 3): boolean => {
    if (!dueDate) return false;
    const targetDate = new Date(dueDate);
    if (Number.isNaN(targetDate.getTime())) return false;
    const now = new Date();
    const diffDays = (targetDate.getTime() - now.getTime()) / (1000 * 3600 * 24);
    return diffDays >= 0 && diffDays <= daysThreshold;
  },

  resolveItemMeta: (
    item: Item,
    columns: Column[] = [],
    projectStates?: Column[],
    fallbackColumn?: Column
  ) => {
    const stateList = projectStates && projectStates.length > 0 ? projectStates : columns;
    const resolvedState =
      item.state && typeof item.state === "object"
        ? {
            id: item.state.id,
            title: item.state.name,
            name: item.state.name,
            group: item.state.group,
            color: item.state.color,
            accentColor: item.state.color,
            slug: item.state.name,
          }
        : stateList.find((c) => resolveColumnId(c) === item.columnId) || fallbackColumn || stateList[0];

    const colTitle = resolvedState?.title || resolvedState?.name || "Backlog";
    const currentColor = resolvedState?.color || resolvedState?.accentColor || "#6B7280";
    const stateGroup = resolvedState?.group || item.stateGroup || item.state?.group || colTitle;
    const isCancelled = Boolean(
      stateGroup === "cancelled" || item.columnId === "cancelled" || item.columnId === "cancel"
    );
    const isCompleted = Boolean(
      item.completed ||
        stateGroup === "completed" ||
        item.columnId === "done" ||
        item.columnId === "completed"
    );

    const rawItem = item as Item & {
      linkCount?: number;
      links?: unknown[];
      attachmentCount?: number;
      attach?: {
        links?: unknown[];
        pages?: Array<{ id: string; title?: string }>;
        papers?: Array<{ id: string; title?: string }>;
        files?: Array<{ id: string; name?: string; title?: string }>;
      };
    };

    const linksCount =
      typeof rawItem.linkCount === "number"
        ? rawItem.linkCount
        : Array.isArray(rawItem.links)
          ? rawItem.links.length
          : (() => {
              const attachObj = item.attachments || rawItem.attach;
              if (
                attachObj &&
                typeof attachObj === "object" &&
                "links" in attachObj &&
                Array.isArray(attachObj.links)
              ) {
                return attachObj.links.length;
              }
              return 0;
            })();

    const rawAttach = item.attachments || rawItem.attach;
    const attachObj = (rawAttach && typeof rawAttach === "object" && !Array.isArray(rawAttach)) ? (rawAttach as Record<string, unknown>) : null;
    const pagesCount = attachObj && Array.isArray(attachObj.pages) ? attachObj.pages.length : 0;
    const papersCount = attachObj && Array.isArray(attachObj.papers) ? attachObj.papers.length : 0;
    const filesCount = attachObj && Array.isArray(attachObj.files) ? attachObj.files.length : (Array.isArray(rawAttach) ? rawAttach.length : 0);

    const attachmentsCount =
      typeof rawItem.attachmentCount === "number"
        ? rawItem.attachmentCount
        : ItemHelpers.countAttachments(item.attachments || rawItem.attach);

    return {
      resolvedState,
      colTitle,
      currentColor,
      stateGroup,
      isCancelled,
      isCompleted,
      linksCount,
      attachmentsCount,
      pagesCount,
      papersCount,
      filesCount,
    };
  },
};
