import { getToolMeta, type ToolPartData } from '../registry/tools';

const UUID_LIKE_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IDENTIFIER_RE = /^[A-Z][A-Z0-9_-]{0,11}-\d+$/i;

const SUBJECT_KEYS = [
  'title',
  'file_path',
  'path',
  'query',
  'name',
  'member',
  'target_bib_file',
  'action',
] as const;

export interface ToolRowSummary {
  /** Archival identifier such as `FLUX-28`, rendered in IBM Plex Mono */
  readonly identifier: string | null;
  /** Primary human subject (work item title, label name, file path, search query) */
  readonly subject: string | null;
  /** Label tags explicitly attached or returned on the entity */
  readonly labels: readonly string[];
  /** Secondary concise traits (`High`, `In Progress`, `@Minh`, `5 files`, etc.) */
  readonly traits: readonly string[];
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function unwrapOutputEntity(
  output: unknown,
): Record<string, unknown> | null {
  const top = asRecord(output);
  if (!top) return null;
  const data = asRecord(top.data) ?? top;
  return (
    asRecord(data.work_item) ??
    asRecord(data.item) ??
    asRecord(data.project) ??
    asRecord(data.label) ??
    data
  );
}

function cleanShortText(val: unknown, maxLen = 80): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.replace(/\s+/g, ' ').trim();
  if (!trimmed) return null;
  return trimmed.length <= maxLen ? trimmed : `${trimmed.slice(0, maxLen - 1)}…`;
}

function extractStringList(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  const out: string[] = [];
  for (const entry of val) {
    if (typeof entry === 'string' && entry.trim()) {
      const s = entry.trim();
      if (!UUID_LIKE_RE.test(s)) out.push(s);
    } else if (entry && typeof entry === 'object') {
      const rec = entry as Record<string, unknown>;
      const labelName =
        (typeof rec.name === 'string' && rec.name.trim()) ||
        (rec.label &&
        typeof rec.label === 'object' &&
        typeof (rec.label as Record<string, unknown>).name === 'string'
          ? ((rec.label as Record<string, unknown>).name as string).trim()
          : '');
      if (labelName) out.push(labelName);
    }
  }
  return Array.from(new Set(out));
}

function capitalizeWord(raw: string): string {
  return raw ? raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase() : raw;
}

function extractResultCountTrait(
  toolName: string,
  output: unknown,
): string | null {
  const top = asRecord(output);
  if (!top) return null;
  const data = asRecord(top.data) ?? top;

  if (toolName === 'list_files' && Array.isArray(data.files)) {
    const n = data.files.length;
    return `${n} ${n === 1 ? 'file' : 'files'}`;
  }
  if (Array.isArray(data.items)) {
    const n = data.items.length;
    return `${n} ${n === 1 ? 'item' : 'items'}`;
  }
  if (Array.isArray(data.work_items)) {
    const n = data.work_items.length;
    return `${n} ${n === 1 ? 'item' : 'items'}`;
  }
  if (Array.isArray(data.results)) {
    const n = data.results.length;
    return `${n} ${n === 1 ? 'result' : 'results'}`;
  }
  if (typeof data.total_overdue === 'number') {
    return `${data.total_overdue} overdue`;
  }
  return null;
}

export function extractToolRowSummary(part: ToolPartData): ToolRowSummary {
  const input = asRecord(part.input);
  const entity = unwrapOutputEntity(part.output);

  // 1. Archival identifier (e.g. FLUX-28)
  const rawIdentifier =
    cleanShortText(entity?.identifier, 24) ??
    cleanShortText(input?.identifier, 24) ??
    (typeof input?.work_item_id === 'string' &&
    IDENTIFIER_RE.test(input.work_item_id.trim())
      ? input.work_item_id.trim().toUpperCase()
      : null);

  // 2. Primary human subject
  let subject: string | null = null;
  if (input) {
    for (const key of SUBJECT_KEYS) {
      const candidate = cleanShortText(input[key], 80);
      if (candidate) {
        subject = candidate;
        break;
      }
    }
  }
  if (!subject && entity) {
    subject =
      cleanShortText(entity.title, 80) ?? cleanShortText(entity.name, 80);
  }
  if (
    !subject &&
    typeof input?.work_item_id === 'string' &&
    !IDENTIFIER_RE.test(input.work_item_id.trim())
  ) {
    const rawId = input.work_item_id.trim();
    subject = UUID_LIKE_RE.test(rawId) ? `#${rawId.slice(0, 8)}` : rawId;
  }

  // 3. Labels attached or returned on work items / papers
  const inputLabels = extractStringList(input?.labels);
  const outputLabels = extractStringList(entity?.labels);
  const labels = inputLabels.length > 0 ? inputLabels : outputLabels;

  // 4. Concise secondary traits (state, priority, assignee, result count)
  const traits: string[] = [];

  const rawState =
    cleanShortText(input?.state, 28) ?? cleanShortText(entity?.state_name, 28);
  if (rawState && !UUID_LIKE_RE.test(rawState)) {
    traits.push(rawState);
  }

  const rawPriority =
    cleanShortText(input?.priority, 16) ??
    (input?.priority !== undefined
      ? null
      : cleanShortText(entity?.priority, 16));
  if (rawPriority && rawPriority.toLowerCase() !== 'none') {
    traits.push(capitalizeWord(rawPriority));
  }

  if (input?.clear_assignee === true) {
    traits.push('Unassigned');
  } else {
    const rawAssignee =
      cleanShortText(input?.assignee, 28) ??
      cleanShortText(entity?.assignee_name, 28);
    if (rawAssignee && !UUID_LIKE_RE.test(rawAssignee)) {
      traits.push(`@${rawAssignee.replace(/^@/, '')}`);
    }
  }

  if (input?.completed === true) {
    traits.push('Completed');
  }

  const countTrait = extractResultCountTrait(part.toolName, part.output);
  if (countTrait) {
    traits.push(countTrait);
  }

  return {
    identifier: rawIdentifier,
    subject,
    labels,
    traits,
  };
}

/**
 * Consecutive homogeneous completed tool calls are grouped so 6–12 repetitive calls
 * (`Created label` x3, `Created work item` x3) collapse into clean scannable sections:
 * - `'inline-list'`: lightweight single-line summary (`Created 3 labels · ML, research, implementation`)
 * - `'sublist'`: shared group header (`Created 3 work items`) with de-duplicated child item rows
 * - `'single'`: single standalone tool call
 */
export type GroupedToolTraceEntry =
  | { readonly kind: 'single'; readonly part: ToolPartData }
  | {
      readonly kind: 'inline-list';
      readonly toolName: string;
      readonly headerLabel: string;
      readonly parts: readonly ToolPartData[];
      readonly subjects: readonly string[];
    }
  | {
      readonly kind: 'sublist';
      readonly toolName: string;
      readonly headerLabel: string;
      readonly parts: readonly ToolPartData[];
    };

const INLINE_LIST_TOOLS = new Set([
  'create_label',
  'delete_label',
  'read_file',
  'add_project_member',
  'remove_project_member',
]);

export function groupConsecutiveTools(
  toolItems: readonly ToolPartData[],
): GroupedToolTraceEntry[] {
  const entries: GroupedToolTraceEntry[] = [];
  let i = 0;

  while (i < toolItems.length) {
    const first = toolItems[i];
    if (first.status !== 'done' || first.error) {
      entries.push({ kind: 'single', part: first });
      i += 1;
      continue;
    }

    let j = i + 1;
    while (
      j < toolItems.length &&
      toolItems[j].toolName === first.toolName &&
      toolItems[j].status === 'done' &&
      !toolItems[j].error
    ) {
      j += 1;
    }

    const slice = toolItems.slice(i, j);
    if (slice.length === 1) {
      entries.push({ kind: 'single', part: first });
      i = j;
      continue;
    }

    const meta = getToolMeta(first.toolName);
    const headerLabel = meta.batchDoneLabel
      ? meta.batchDoneLabel(slice.length)
      : `${meta.doneLabel} (${slice.length})`;

    const summaries = slice.map(extractToolRowSummary);
    const canInlineList =
      INLINE_LIST_TOOLS.has(first.toolName) &&
      summaries.every(
        (s) =>
          Boolean(s.subject) &&
          (s.subject?.length ?? 0) <= 36 &&
          s.labels.length === 0 &&
          s.traits.length === 0,
      );

    if (canInlineList) {
      entries.push({
        kind: 'inline-list',
        toolName: first.toolName,
        headerLabel,
        parts: slice,
        subjects: summaries.map((s) => s.subject!),
      });
    } else {
      entries.push({
        kind: 'sublist',
        toolName: first.toolName,
        headerLabel,
        parts: slice,
      });
    }

    i = j;
  }

  return entries;
}

export function buildCollapsedTracePreview(
  entries: readonly GroupedToolTraceEntry[],
): string {
  const chunks: string[] = [];
  for (const entry of entries) {
    if (entry.kind === 'single') {
      const meta = getToolMeta(entry.part.toolName);
      chunks.push(
        entry.part.status === 'done' ? meta.doneLabel : meta.label,
      );
    } else {
      chunks.push(entry.headerLabel);
    }
    if (chunks.length >= 3) break;
  }
  const extra = entries.length - chunks.length;
  return extra > 0 ? `${chunks.join(', ')} +${extra}` : chunks.join(', ');
}
