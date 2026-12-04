import {
  GitMerge,
  ShieldAlert,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import type { HitlInterrupt } from '../../types/message';
import { getToolMeta } from '../registry/tools';

export interface AffectedItem {
  id: string;
  title: string;
}

export interface ActionMeta {
  isDestructive: boolean;
  headerTitle: string;
  HeaderIcon: LucideIcon;
  confirmLabel: string;
  submittingLabel: string;
  cancelLabel: string;
}

const UUID_PAREN_REGEX =
  /\s*\([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\)/gi;

const STRUCTURED_ARG_KEYS = new Set([
  'items',
  'item_ids',
  'duplicates',
  'duplicate_item_ids',
  'primary_item_id',
  'primary_title',
]);

interface StaticActionSpec {
  isDestructive: boolean;
  headerTitle: string;
  confirmLabel: string;
  submittingLabel: string;
  cancelLabel: string;
  iconOverride?: LucideIcon;
}

const STATIC_TOOL_ACTIONS: Readonly<Record<string, StaticActionSpec>> = {
  merge_duplicates: {
    isDestructive: true,
    headerTitle: 'Merge duplicate items',
    confirmLabel: 'Merge items',
    submittingLabel: 'Merging…',
    cancelLabel: 'Cancel',
    iconOverride: GitMerge,
  },
  add_bibtex_entries: {
    isDestructive: false,
    headerTitle: 'Add BibTeX Entries',
    confirmLabel: 'Add to .bib',
    submittingLabel: 'Adding…',
    cancelLabel: 'Reject',
  },
  resolve_citation: {
    isDestructive: false,
    headerTitle: 'Resolve & Add Citation',
    confirmLabel: 'Resolve & Add',
    submittingLabel: 'Resolving…',
    cancelLabel: 'Reject',
  },
  sync_library_citations: {
    isDestructive: false,
    headerTitle: 'Sync Library Citations',
    confirmLabel: 'Sync Collection',
    submittingLabel: 'Syncing…',
    cancelLabel: 'Reject',
  },
  create_review_suggestion: {
    isDestructive: false,
    headerTitle: 'Create Track Changes Suggestion',
    confirmLabel: 'Create Suggestion',
    submittingLabel: 'Creating…',
    cancelLabel: 'Reject',
  },
  push_to_github: {
    isDestructive: false,
    headerTitle: 'Push to GitHub',
    confirmLabel: 'Push',
    submittingLabel: 'Pushing…',
    cancelLabel: 'Cancel',
  },
  remove_project_member: {
    isDestructive: true,
    headerTitle: 'Remove Project Member',
    confirmLabel: 'Remove Member',
    submittingLabel: 'Removing…',
    cancelLabel: 'Cancel',
  },
  update_member_role: {
    isDestructive: false,
    headerTitle: 'Update Member Role',
    confirmLabel: 'Update Role',
    submittingLabel: 'Updating…',
    cancelLabel: 'Reject',
  },
  update_project: {
    isDestructive: false,
    headerTitle: 'Update Project Settings',
    confirmLabel: 'Save Changes',
    submittingLabel: 'Saving…',
    cancelLabel: 'Reject',
  },
  delete_label: {
    isDestructive: true,
    headerTitle: 'Delete Project Label',
    confirmLabel: 'Delete Label',
    submittingLabel: 'Deleting…',
    cancelLabel: 'Cancel',
  },
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

export function shortId(id: string): string {
  return id.length > 12 ? id.slice(0, 8) : id;
}

export function stripTrailingUuid(text: string): string {
  return text.replace(UUID_PAREN_REGEX, '').replace(/\s{2,}/g, ' ').trim();
}

export function extractTrashItems(
  args?: Record<string, unknown>,
): AffectedItem[] {
  const rawItems = args?.items;
  if (Array.isArray(rawItems) && rawItems.length > 0) {
    const parsed = rawItems
      .map((entry): AffectedItem | null => {
        const rec = asRecord(entry);
        if (!rec) return null;
        const id = typeof rec.id === 'string' ? rec.id.trim() : '';
        const title = typeof rec.title === 'string' ? rec.title.trim() : '';
        if (!id && !title) return null;
        return { id, title };
      })
      .filter((item): item is AffectedItem => item !== null);
    if (parsed.length > 0) return parsed;
  }

  const rawIds = args?.item_ids;
  if (Array.isArray(rawIds)) {
    return rawIds
      .filter(
        (id): id is string => typeof id === 'string' && id.trim().length > 0,
      )
      .map((id) => ({ id: id.trim(), title: '' }));
  }

  return [];
}

export function extractMergeData(args?: Record<string, unknown>): {
  primary: AffectedItem;
  duplicates: AffectedItem[];
} {
  const primaryId =
    typeof args?.primary_item_id === 'string'
      ? args.primary_item_id.trim()
      : '';
  const primaryTitle =
    typeof args?.primary_title === 'string' ? args.primary_title.trim() : '';

  const rawDuplicates = args?.duplicates;
  let duplicates: AffectedItem[] = [];
  if (Array.isArray(rawDuplicates) && rawDuplicates.length > 0) {
    duplicates = rawDuplicates
      .map((entry): AffectedItem | null => {
        const rec = asRecord(entry);
        if (!rec) return null;
        const id = typeof rec.id === 'string' ? rec.id.trim() : '';
        const title = typeof rec.title === 'string' ? rec.title.trim() : '';
        if (!id && !title) return null;
        return { id, title };
      })
      .filter((item): item is AffectedItem => item !== null);
  } else if (Array.isArray(args?.duplicate_item_ids)) {
    duplicates = args.duplicate_item_ids
      .filter(
        (id): id is string => typeof id === 'string' && id.trim().length > 0,
      )
      .map((id) => ({ id: id.trim(), title: '' }));
  }

  return {
    primary: { id: primaryId, title: primaryTitle },
    duplicates,
  };
}

function formatFieldLabel(key: string): string {
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatFieldValue(value: unknown): string | null {
  if (typeof value === 'string') {
    const cleaned = stripTrailingUuid(value);
    return cleaned.length > 0 ? cleaned : null;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return null;
    const primitives = value.filter(
      (item) =>
        typeof item === 'string' ||
        typeof item === 'number' ||
        typeof item === 'boolean',
    );
    if (primitives.length !== value.length) return null;
    const preview = primitives.slice(0, 3).map(String).join(', ');
    return primitives.length > 3
      ? `${preview} (+${primitives.length - 3} more)`
      : preview;
  }
  return null;
}

export function extractGenericFields(
  args?: Record<string, unknown>,
): Array<{ label: string; value: string }> {
  if (!args) return [];
  const fields: Array<{ label: string; value: string }> = [];
  for (const [key, rawValue] of Object.entries(args)) {
    if (STRUCTURED_ARG_KEYS.has(key)) continue;
    const formatted = formatFieldValue(rawValue);
    if (!formatted) continue;
    fields.push({ label: formatFieldLabel(key), value: formatted });
    if (fields.length >= 6) break;
  }
  return fields;
}

export function resolveActionMeta(
  interrupts: readonly HitlInterrupt[],
): ActionMeta {
  const isDestructive = interrupts.some((intr) => {
    if (intr.tool === 'trash_items' || intr.tool === 'merge_duplicates') {
      return true;
    }
    return intr.tool ? getToolMeta(intr.tool).category === 'delete' : false;
  });

  if (interrupts.length === 1) {
    const intr = interrupts[0];
    const tool = intr?.tool || '';

    if (tool === 'trash_items') {
      const items = extractTrashItems(intr?.args);
      return {
        isDestructive: true,
        headerTitle:
          items.length > 1
            ? `Move ${items.length} items to Trash`
            : 'Move to Trash',
        HeaderIcon: Trash2,
        confirmLabel: 'Move to Trash',
        submittingLabel: 'Moving…',
        cancelLabel: 'Cancel',
      };
    }

    if (tool === 'delete_work_item') {
      const mode = intr?.args?.mode === 'delete' ? 'delete' : 'archive';
      const meta = getToolMeta(tool);
      return {
        isDestructive: true,
        headerTitle:
          mode === 'delete' ? 'Delete Work Item' : 'Archive Work Item',
        HeaderIcon: meta.icon,
        confirmLabel: mode === 'delete' ? 'Delete Item' : 'Archive Item',
        submittingLabel: 'Updating…',
        cancelLabel: 'Cancel',
      };
    }

    const staticSpec = STATIC_TOOL_ACTIONS[tool];
    if (staticSpec) {
      return {
        isDestructive: staticSpec.isDestructive,
        headerTitle: staticSpec.headerTitle,
        HeaderIcon: staticSpec.iconOverride ?? getToolMeta(tool).icon,
        confirmLabel: staticSpec.confirmLabel,
        submittingLabel: staticSpec.submittingLabel,
        cancelLabel: staticSpec.cancelLabel,
      };
    }

    const meta = tool ? getToolMeta(tool) : null;
    return {
      isDestructive,
      headerTitle: meta?.label || 'Confirm action',
      HeaderIcon: meta?.icon || ShieldAlert,
      confirmLabel: 'Approve',
      submittingLabel: 'Applying…',
      cancelLabel: isDestructive ? 'Cancel' : 'Reject',
    };
  }

  return {
    isDestructive,
    headerTitle:
      interrupts.length > 1
        ? `Confirm ${interrupts.length} actions`
        : 'Confirm action',
    HeaderIcon: isDestructive ? Trash2 : ShieldAlert,
    confirmLabel: 'Approve',
    submittingLabel: 'Applying…',
    cancelLabel: isDestructive ? 'Cancel' : 'Reject',
  };
}
