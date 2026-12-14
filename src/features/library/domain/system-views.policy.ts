/**
 * Pure Domain Policy: System Views, Retraction State & "My Publications" Authorship / Open Access License Guard
 */

import type {
  Item,
  OpenAccessLicenseBadge,
} from '@/features/library/types/core.types';
import { isRecord, asRecord, getStringField, toStringArray } from './type-guards';

export type { OpenAccessLicenseBadge };

export function safeHttpUrl(raw?: string | null): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

interface RetractionInfo {
  nature?: string;
  reason?: string;
  reasons?: string[];
  formattedReason?: string;
  title: string;
  noticeUrl?: string;
  noticeDoi?: string;
  date?: string;
}

export function isItemRetracted(item: unknown): boolean {
  if (!isRecord(item)) return false;
  const meta = asRecord(item.metadata);
  const retObj = asRecord(item.retraction);
  return (
    item.isRetracted === true ||
    item.is_retracted === true ||
    item.retractionStatus === 'retracted' ||
    meta?.isRetracted === true ||
    meta?.is_retracted === true ||
    meta?.retractionStatus === 'retracted' ||
    retObj?.isRetracted === true
  );
}

export function formatRetractionReason(raw?: string, nature?: string): string {
  if (!raw || typeof raw !== 'string' || !raw.trim()) {
    if (nature === 'expression_of_concern') {
      return 'An expression of concern has been published regarding the integrity of this article.';
    }
    if (nature === 'correction') {
      return 'A publisher correction notice has been issued for this publication.';
    }
    return 'This publication has been flagged as retracted or unreliable by academic integrity audits.';
  }
  let text = raw.replace(/\r?\n+/g, ' ').trim();
  text = text.replace(/\bauthors\s+inability\b/gi, "authors' inability");
  text = text.replace(/\bauthor\s+inability\b/gi, "author's inability");
  if (text.length > 0) {
    text = text.charAt(0).toUpperCase() + text.slice(1);
  }
  if (text.length > 5 && !/[.!?]$/.test(text)) {
    text += '.';
  }
  return text;
}

/**
 * Splits formatted retraction text into structured prefix (e.g. "Retracted on June 5, 2020:")
 * and body reason text for clear typographical hierarchy.
 */
export function parseRetractionReasonParts(text?: string): { prefix?: string; body: string } {
  if (!text || typeof text !== 'string') return { body: '' };
  const m = text.match(/^(Retracted(?:\s+on\s+[A-Za-z]+\s+\d{1,2},\s+\d{4})?)(?:\s*[:—–-]\s*(.*)|\s+(due\s+to\s+.*))$/i);
  if (m) {
    const prefix = m[1].trim() + ':';
    const rest = (m[2] || m[3] || '').trim();
    const body = rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : '';
    return { prefix, body };
  }
  return { body: text };
}

function getRetractionTitle(nature?: string): string {
  if (nature === 'expression_of_concern') {
    return 'Expression of Concern';
  }
  if (nature === 'correction') {
    return 'Publisher Correction Notice';
  }
  return 'This item has been retracted';
}

/** Normalised retraction details (reason, reasons, notice link, noticeDoi, date) for display. */
export function getRetractionInfo(item: unknown): RetractionInfo {
  if (!isRecord(item)) {
    return { title: 'This item has been retracted' };
  }
  const d = asRecord(item.retractionDetails) ?? {};
  const r = asRecord(item.retraction) ?? {};
  const m = asRecord(item.metadata) ?? {};

  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
  const strArr = (v: unknown): string[] | undefined => {
    if (!Array.isArray(v)) return undefined;
    const list = v.map((x) => (typeof x === 'string' ? x.trim() : '')).filter(Boolean);
    return list.length > 0 ? list : undefined;
  };

  const nature =
    str(d.nature) ??
    str(r.nature) ??
    str(m.retractionNature) ??
    str(item.retractionNature);

  const reasons =
    strArr(d.reasons) ??
    strArr(d.retractionReasons) ??
    strArr(r.reasons) ??
    strArr(r.retractionReasons) ??
    strArr(m.retractionReasons) ??
    strArr(item.retractionReasons);

  const rawReason =
    str(d.reason) ??
    str(r.reason) ??
    str(m.retractionReason) ??
    str(item.retractionReason) ??
    (reasons && reasons.length > 0 ? reasons.join('; ') : undefined);

  const noticeDoi =
    str(d.noticeDoi) ??
    str(d.retractionNoticeDoi) ??
    str(r.noticeDoi) ??
    str(r.retractionNoticeDoi) ??
    str(m.retractionNoticeDoi) ??
    str(item.retractionNoticeDoi);

  const itemDoi = str(item.doi);
  const rawNoticeUrl =
    str(d.noticeUrl) ??
    str(r.noticeUrl) ??
    str(m.noticeUrl) ??
    str(item.noticeUrl) ??
    (noticeDoi ? `https://doi.org/${noticeDoi.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')}` : undefined) ??
    (itemDoi ? `https://doi.org/${itemDoi}` : undefined);
  const noticeUrl = safeHttpUrl(rawNoticeUrl);

  const date =
    str(d.date) ??
    str(d.retractionDate) ??
    str(r.date) ??
    str(r.retractionDate) ??
    str(m.retractionDate) ??
    str(item.retractionDate);

  return {
    nature,
    reason: rawReason,
    reasons,
    formattedReason: formatRetractionReason(rawReason, nature),
    title: getRetractionTitle(nature),
    noticeUrl,
    noticeDoi,
    date,
  };
}

// ── System Views & Open Access License Policy ───────────────────────────────

const KNOWN_LICENSES: Record<string, { label: string; isOpenAccess: boolean; url: string }> = {
  'cc-by-4.0': {
    label: 'CC BY 4.0',
    isOpenAccess: true,
    url: 'https://creativecommons.org/licenses/by/4.0/',
  },
  'cc-by': {
    label: 'CC BY 4.0',
    isOpenAccess: true,
    url: 'https://creativecommons.org/licenses/by/4.0/',
  },
  'cc-by-sa-4.0': {
    label: 'CC BY-SA 4.0',
    isOpenAccess: true,
    url: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  'cc-by-nc-4.0': {
    label: 'CC BY-NC 4.0',
    isOpenAccess: true,
    url: 'https://creativecommons.org/licenses/by-nc/4.0/',
  },
  'cc-by-nc-nd-4.0': {
    label: 'CC BY-NC-ND 4.0',
    isOpenAccess: true,
    url: 'https://creativecommons.org/licenses/by-nc-nd/4.0/',
  },
  'cc0-1.0': {
    label: 'CC0 1.0 Public Domain',
    isOpenAccess: true,
    url: 'https://creativecommons.org/publicdomain/zero/1.0/',
  },
  'cc0': {
    label: 'CC0 1.0 Public Domain',
    isOpenAccess: true,
    url: 'https://creativecommons.org/publicdomain/zero/1.0/',
  },
  'mit': {
    label: 'MIT License',
    isOpenAccess: true,
    url: 'https://opensource.org/licenses/MIT',
  },
  'apache-2.0': {
    label: 'Apache 2.0',
    isOpenAccess: true,
    url: 'https://www.apache.org/licenses/LICENSE-2.0',
  },
  'arxiv-nonexclusive-distrib-1.0': {
    label: 'arXiv Non-Exclusive Distribution',
    isOpenAccess: true,
    url: 'https://arxiv.org/licenses/nonexclusive-distrib/1.0/',
  },
};

export function resolveOpenAccessLicenseBadge(
  item: Record<string, unknown>,
): OpenAccessLicenseBadge | null {
  const extra = asRecord(item.extraFields) ?? {};
  const meta = asRecord(item.metadata) ?? {};

  const rawLicense =
    item.license ??
    item.rights ??
    extra.license ??
    extra.rights ??
    meta.license ??
    meta.rights;

  if (typeof rawLicense !== 'string' || !rawLicense.trim()) {
    return null;
  }

  const normalized = rawLicense.trim().toLowerCase().replace(/\s+/g, '-');
  const known = KNOWN_LICENSES[normalized];
  if (known) {
    return {
      code: rawLicense.trim().toUpperCase(),
      label: known.label,
      isOpenAccess: known.isOpenAccess,
      url: known.url,
    };
  }

  const isCcOrOa =
    normalized.startsWith('cc-') ||
    normalized.includes('creative-commons') ||
    normalized.includes('open-access');

  return {
    code: rawLicense.trim(),
    label: rawLicense.trim(),
    isOpenAccess: isCcOrOa,
  };
}

function isItemTrashed(item: Record<string, unknown>): boolean {
  return (
    item.isTrashed === true ||
    item.trashed === true ||
    (typeof item.deletedAt === 'string' && item.deletedAt.trim().length > 0)
  );
}

export function isItemInMyPublications(item: Record<string, unknown>): boolean {
  const extra = asRecord(item.extraFields) ?? {};
  const meta = asRecord(item.metadata) ?? {};
  return (
    item.isMyPublication === true ||
    item.isInMyPublications === true ||
    item.inPublications === true ||
    extra.isMyPublication === true ||
    extra.isInMyPublications === true ||
    extra.inPublications === true ||
    meta.isMyPublication === true ||
    meta.isInMyPublications === true ||
    meta.inPublications === true
  );
}

function isItemUnfiled(item: Record<string, unknown>): boolean {
  const colIds = Array.isArray(item.collectionIds) ? item.collectionIds : [];
  const cols = Array.isArray(item.collections) ? item.collections : [];
  const singleColId =
    typeof item.collectionId === 'string' && item.collectionId.trim()
      ? item.collectionId.trim()
      : null;
  return colIds.length === 0 && cols.length === 0 && !singleColId;
}

export function isItemStarred(item: Record<string, unknown>): boolean {
  return Boolean(item.isStarred || item.starred);
}

function isItemUnread(item: Record<string, unknown>): boolean {
  const status = typeof item.readStatus === 'string' ? item.readStatus.trim().toLowerCase() : '';
  if (status) return status === 'unread';
  return !item.isRead;
}

function doesItemHavePdf(item: Record<string, unknown>): boolean {
  if (item.hasFile === true || item.hasPdf === true) return true;
  if (typeof item.fileUrl === 'string' && item.fileUrl.trim().length > 0) return true;
  if (typeof item.openAccessPdfUrl === 'string' && item.openAccessPdfUrl.trim().length > 0) return true;
  if (Array.isArray(item.attachments)) {
    return item.attachments.some((att) => {
      if (!isRecord(att)) return false;
      return (
        att.attachmentType === 'primary_pdf' ||
        att.mimeType === 'application/pdf' ||
        (typeof att.filename === 'string' && att.filename.toLowerCase().endsWith('.pdf'))
      );
    });
  }
  return false;
}

function isItemBroken(item: Record<string, unknown>): boolean {
  if (Array.isArray(item.qualityIssues) && item.qualityIssues.length > 0) return true;
  if (typeof item.qualityScore === 'number' && item.qualityScore < 50) return true;
  const title = typeof item.title === 'string' ? item.title.trim() : '';
  return !title || title === 'Untitled' || title === 'Untitled Item';
}

/**
 * Canonical predicate determining whether an item matches a given system view (`all`, `starred`,
 * `favorites`, `trash`, `unfiled`, `my-publications`, `publications`, `retracted`, `recent`,
 * `unread`, `has_pdf`, `broken`).
 */
function doesItemMatchSystemView(
  item: Record<string, unknown>,
  view: string,
): boolean {
  const normalizedView = view.trim().toLowerCase();
  if (normalizedView === 'trash') {
    return isItemTrashed(item);
  }
  if (isItemTrashed(item)) {
    return false;
  }

  switch (normalizedView) {
    case 'all':
      return true;
    case 'recent':
      return Boolean(item.lastReadAt);
    case 'starred':
    case 'favorites':
      return isItemStarred(item);
    case 'unfiled':
      return isItemUnfiled(item);
    case 'my-publications':
    case 'publications':
      return isItemInMyPublications(item);
    case 'retracted':
      return isItemRetracted(item);
    case 'unread':
      return isItemUnread(item);
    case 'has_pdf':
    case 'has-pdf':
      return doesItemHavePdf(item);
    case 'broken':
      return isItemBroken(item);
    default:
      return true;
  }
}

export function isTrashQueryKey(queryKey: readonly unknown[]): boolean {
  if (queryKey[2] === 'trash' || queryKey[3] === 'trash') return true;
  const params = queryKey[3];
  if (params && typeof params === 'object' && (params as { view?: unknown }).view === 'trash') {
    return true;
  }
  return false;
}

function extractNormalizedItemTags(item: Item): string[] {
  if (!Array.isArray(item.tags)) return [];
  return item.tags
    .map((t) => {
      if (typeof t === 'string') return t.trim().toLowerCase();
      if (t && typeof t === 'object' && 'name' in t && typeof (t as { name?: unknown }).name === 'string') {
        return ((t as { name: string }).name || '').trim().toLowerCase();
      }
      return '';
    })
    .filter(Boolean);
}

export function doesItemMatchQueryFilter(
  item: Item,
  params: Record<string, unknown> | undefined,
): boolean {
  if (!params || typeof params !== 'object') return true;
  const view = typeof params.view === 'string' ? params.view : undefined;
  const rec = item as Record<string, unknown>;

  if (view) {
    if (!doesItemMatchSystemView(rec, view)) return false;
    if (view === 'trash') return true;
  } else if (isItemTrashed(rec)) {
    return false;
  }
  if (Boolean(params.starred) && !isItemStarred(rec)) return false;
  if (Boolean(params.unfiled) && !isItemUnfiled(rec)) return false;

  const collectionId = typeof params.collectionId === 'string' ? params.collectionId : undefined;
  if (collectionId) {
    const colIds = Array.isArray(item.collectionIds) ? item.collectionIds : [];
    const singleColId = getStringField(rec, 'collectionId');
    const expandedIds = Array.isArray(params.collectionIds) ? toStringArray(params.collectionIds) : null;
    if (expandedIds && expandedIds.length > 0) {
      if (!colIds.some((c) => expandedIds.includes(c)) && (!singleColId || !expandedIds.includes(singleColId))) return false;
    } else if (params.includeSubcollections === false) {
      if (!colIds.includes(collectionId) && singleColId !== collectionId) return false;
    } else if (Array.isArray(item.collectionIds) && colIds.length === 0 && !singleColId) {
      return false;
    }
  }

  if (typeof params.tag === 'string' && params.tag.trim()) {
    const requiredTags = params.tag
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    if (requiredTags.length > 0) {
      const itemTagSet = new Set(extractNormalizedItemTags(item));
      if (!requiredTags.every((req) => itemTagSet.has(req))) return false;
    }
  } else if (Array.isArray(params.tag) && params.tag.length > 0) {
    const requiredTags = toStringArray(params.tag).map((t) => t.trim().toLowerCase()).filter(Boolean);
    if (requiredTags.length > 0) {
      const itemTagSet = new Set(extractNormalizedItemTags(item));
      if (!requiredTags.every((req) => itemTagSet.has(req))) return false;
    }
  }

  const rawTypeParam = params.itemType ?? params.type;
  const targetTypes = Array.isArray(rawTypeParam)
    ? toStringArray(rawTypeParam).flatMap((v) => v.split(',')).map((t) => t.trim().toLowerCase()).filter(Boolean)
    : typeof rawTypeParam === 'string' && rawTypeParam.trim()
      ? rawTypeParam.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean)
      : [];
  if (targetTypes.length > 0) {
    const currentType = (item.itemType || getStringField(rec, 'type') || '').trim().toLowerCase();
    if (!currentType || !targetTypes.includes(currentType)) return false;
  }

  const rawReadStatus = params.readStatus;
  const targetStatuses = Array.isArray(rawReadStatus)
    ? toStringArray(rawReadStatus).flatMap((v) => v.split(','))
    : typeof rawReadStatus === 'string' && rawReadStatus.trim()
      ? rawReadStatus.split(',')
      : [];
  const normalizedTargetStatuses = targetStatuses
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .map((s) => (s === 'read' ? 'completed' : s));
  if (normalizedTargetStatuses.length > 0) {
    const currentStatus = (item.readStatus || (item.isRead ? 'completed' : 'unread')).trim().toLowerCase();
    if (!normalizedTargetStatuses.includes(currentStatus)) return false;
  }

  if (params.hasFile !== undefined && params.hasFile !== '') {
    const wantFile =
      params.hasFile === true || (typeof params.hasFile === 'string' && params.hasFile.toLowerCase() === 'true');
    const wantNoFile =
      params.hasFile === false || (typeof params.hasFile === 'string' && params.hasFile.toLowerCase() === 'false');
    if (wantFile && !doesItemHavePdf(rec)) return false;
    if (wantNoFile && doesItemHavePdf(rec)) return false;
  }

  if (params.hasNotes !== undefined && params.hasNotes !== '') {
    const wantNotes =
      params.hasNotes === true || (typeof params.hasNotes === 'string' && params.hasNotes.toLowerCase() === 'true');
    const wantNoNotes =
      params.hasNotes === false || (typeof params.hasNotes === 'string' && params.hasNotes.toLowerCase() === 'false');
    const hasNotes =
      Number(rec.notesCount ?? rec.noteCount ?? 0) > 0 ||
      (Array.isArray(item.notes) && item.notes.length > 0);
    if (wantNotes && !hasNotes) return false;
    if (wantNoNotes && hasNotes) return false;
  }

  const fromYearNum = params.fromYear !== undefined && params.fromYear !== '' ? Number(params.fromYear) : NaN;
  const toYearNum = params.toYear !== undefined && params.toYear !== '' ? Number(params.toYear) : NaN;
  if (Number.isFinite(fromYearNum) || Number.isFinite(toYearNum)) {
    const itemYear = typeof item.year === 'number' ? item.year : Number(rec.year);
    if (!Number.isFinite(itemYear) || itemYear <= 0) return false;
    if (Number.isFinite(fromYearNum) && itemYear < fromYearNum) return false;
    if (Number.isFinite(toYearNum) && itemYear > toYearNum) return false;
  }

  return true;
}

export const MEMBERSHIP_MUTATION_KEYS = new Set([
  'isStarred', 'starred', 'deletedAt', 'trashed', 'isTrashed', 'status',
  'readStatus', 'isRead', 'collectionId', 'collectionIds', 'collections',
  'isMyPublication', 'isInMyPublications', 'inPublications',
  'isRetracted', 'retractionStatus', 'itemType', 'type', 'hasFile', 'attachments',
]);

export function doesPatchAffectMembership(patch?: Record<string, unknown> | null): boolean {
  if (!patch || typeof patch !== 'object') return false;
  for (const key of Object.keys(patch)) {
    if (MEMBERSHIP_MUTATION_KEYS.has(key)) return true;
  }
  return false;
}

export function isMetadataOnlyPatch(patch?: Record<string, unknown> | null): boolean {
  if (!patch || typeof patch !== 'object') return false;
  const keys = Object.keys(patch);
  if (keys.length === 0) return true;
  return !keys.some((k) => MEMBERSHIP_MUTATION_KEYS.has(k) || k === 'tags' || k === 'itemTags');
}

const MEMBERSHIP_STATE_EXTRACTORS: ReadonlyArray<(it: Record<string, unknown>) => unknown> = [
  isItemStarred,
  isItemTrashed,
  isItemInMyPublications,
  isItemRetracted,
  doesItemHavePdf,
  (it) => (it as { status?: string }).status ?? null,
  (it) => (it as { readStatus?: string }).readStatus ?? null,
  (it) => (it as { itemType?: string }).itemType ?? null,
  (it) => (it as { type?: string }).type ?? null,
  (it) => (it as { collectionId?: string }).collectionId ?? null,
];

export function hasMembershipFieldsChanged(
  oldItem: Item | null,
  updatedItem: Item,
  membershipPatch?: Record<string, unknown>,
): boolean {
  if (
    membershipPatch &&
    !doesPatchAffectMembership(membershipPatch) &&
    !('tags' in membershipPatch) &&
    !('itemTags' in membershipPatch)
  ) {
    return false;
  }
  const nextRec = updatedItem as Record<string, unknown>;
  const nextCols = Array.isArray(updatedItem.collectionIds) ? updatedItem.collectionIds : [];
  if (!oldItem) {
    return (
      nextCols.length > 0 ||
      Boolean(getStringField(nextRec, 'collectionId')) ||
      isItemStarred(nextRec) ||
      isItemTrashed(nextRec) ||
      isItemInMyPublications(nextRec) ||
      isItemRetracted(nextRec) ||
      doesItemHavePdf(nextRec)
    );
  }
  const oldRec = oldItem as Record<string, unknown>;
  if (MEMBERSHIP_STATE_EXTRACTORS.some((fn) => fn(oldRec) !== fn(nextRec))) {
    return true;
  }
  const oldCols = Array.isArray(oldItem.collectionIds) ? oldItem.collectionIds : [];
  if (oldCols.length !== nextCols.length) return true;
  const oldSet = new Set(oldCols);
  if (nextCols.some((c) => !oldSet.has(c))) return true;

  const oldTags = extractNormalizedItemTags(oldItem);
  const nextTags = extractNormalizedItemTags(updatedItem);
  if (oldTags.length !== nextTags.length) return true;
  const oldTagSet = new Set(oldTags);
  return nextTags.some((t) => !oldTagSet.has(t));
}
