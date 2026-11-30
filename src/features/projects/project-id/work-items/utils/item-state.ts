import type {
  Column,
  State,
  StateGroup,
} from "@/features/projects/project-id/work-items/types/item.types";
import {
  STATE_GROUPS,
  DEFAULT_STATES,
} from "@/features/projects/project-id/work-items/types/item.types";

export function resolveColumnId(column?: Pick<Column, "id"> | null): string {
  return column?.id ?? "";
}

export function resolveColumnColor(
  columnId?: string | Partial<Column> | null,
  accentColor?: string
): string {
  if (!columnId) return accentColor || "#6B7280";
  if (typeof columnId === "object") {
    const colObj = columnId as Record<string, unknown>;
    const colColor =
      (typeof colObj.color === "string" ? colObj.color : undefined) ||
      (typeof colObj.accentColor === "string" ? colObj.accentColor : undefined);
    return colColor || accentColor || "#6B7280";
  }
  return accentColor || "#6B7280";
}

export function resolveItemId(target?: { id?: string; itemId?: string; workItemId?: string } | null): string {
  if (!target) return "";
  return target.id ?? target.workItemId ?? target.itemId ?? "";
}

export function resolveStateId(state?: Pick<State, "id"> | null): string {
  return state?.id ?? "";
}

export const resolveStateColor = resolveColumnColor;

export function resolveStateTitle(state?: Partial<State> | null): string {
  if (!state) return "";
  return state.name || state.title || state.id || "";
}

export const STATE_GROUP_KEYWORD_RULES: ReadonlyArray<{
  group: StateGroup;
  keywords: ReadonlyArray<string>;
}> = [
  { group: "backlog", keywords: ["backlog"] },
  {
    group: "completed",
    keywords: ["done", "completed", "complete", "closed", "resolved"],
  },
  {
    group: "cancelled",
    keywords: ["cancel", "rejected", "abandon", "wontfix", "won't fix"],
  },
  {
    group: "started",
    keywords: ["doing", "progress", "started", "review", "testing", "qa", "dev"],
  },
];

export function inferStateGroup(
  id?: string | null,
  name?: string | null,
  existingGroup?: string | null
): StateGroup {
  if (
    existingGroup &&
    (STATE_GROUPS as readonly string[]).includes(existingGroup)
  ) {
    return existingGroup as StateGroup;
  }
  if (id && (STATE_GROUPS as readonly string[]).includes(id)) {
    return id as StateGroup;
  }
  const combined = `${id || ""} ${name || ""}`.toLowerCase().trim();
  for (const rule of STATE_GROUP_KEYWORD_RULES) {
    if (rule.keywords.some((kw) => combined.includes(kw))) {
      return rule.group;
    }
  }
  return "unstarted";
}

export function normalizeStates(raw: unknown): Column[] {
  if (!raw || !Array.isArray(raw) || raw.length === 0) {
    return [...DEFAULT_STATES];
  }
  const result: Column[] = raw.map((item, index) => {
    const rawObj =
      item && typeof item === "object"
        ? (item as Record<string, unknown>)
        : {};
    const rawId =
      typeof rawObj.id === "string" && rawObj.id.trim()
        ? rawObj.id.trim()
        : `state-${index + 1}`;
    const rawName =
      typeof rawObj.name === "string" && rawObj.name.trim()
        ? rawObj.name.trim()
        : typeof rawObj.title === "string" && rawObj.title.trim()
          ? rawObj.title.trim()
          : rawId;
    const group: StateGroup =
      typeof rawObj.group === "string" &&
      (STATE_GROUPS as readonly string[]).includes(rawObj.group)
        ? (rawObj.group as StateGroup)
        : inferStateGroup(rawId, rawName);
    const groupColorMap: Record<StateGroup, string> = {
      backlog: "#6B7280",
      unstarted: "#94A3B8",
      started: "#D97706",
      completed: "#1A7F37",
      cancelled: "#EF4444",
    };
    const rawCustom =
      (typeof rawObj.color === "string" && rawObj.color.trim() ? rawObj.color.trim() : undefined) ||
      (typeof rawObj.accentColor === "string" && rawObj.accentColor.trim() ? rawObj.accentColor.trim() : undefined);
    const isLegacyCancelledGray =
      group === "cancelled" &&
      rawCustom &&
      ["#9ca3af", "#6b7280", "#94a3b8", "#8a9093"].includes(rawCustom.toLowerCase());
    const color = (!isLegacyCancelledGray ? rawCustom : undefined) || groupColorMap[group] || "#6B7280";
    return {
      id: rawId,
      name: rawName,
      title: rawName,
      slug: (rawObj.slug as string) || rawId,
      group,
      color,
      accentColor: color,
      sequence:
        typeof rawObj.sequence === "number" && !isNaN(rawObj.sequence)
          ? rawObj.sequence
          : (index + 1) * 1000,
      isDefault: Boolean(rawObj.isDefault),
      description:
        typeof rawObj.description === "string" ? rawObj.description : undefined,
    };
  });

  const defaultCount = result.filter((s) => s.isDefault).length;
  if (defaultCount === 0) {
    const preferred =
      result.find((s) => s.group === "backlog") ||
      result.find((s) => s.group === "unstarted") ||
      result[0];
    if (preferred) preferred.isDefault = true;
  } else if (defaultCount > 1) {
    let foundFirst = false;
    for (const s of result) {
      if (s.isDefault) {
        if (!foundFirst) foundFirst = true;
        else s.isDefault = false;
      }
    }
  }

  return result.sort((a, b) => a.sequence - b.sequence);
}
