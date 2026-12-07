import type {
  DiffStatus,
  DuplicateGroupMergeDraft,
  FieldOptionValue,
  Item,
  ItemFieldDiff,
} from '@/features/library/types/core.types';
import { getItemTypeDefinition } from '@/features/library/domain/metadata/item-type-registry';
import { isValidValue } from '@/features/library/domain/metadata/sanitizers';
import { getItemDisplayTitle, getItemDisplayDate, getPublicationVenue } from '@/features/library/domain/metadata/extra';
import { buildStructuredCreatorsFromAuthors } from '@/features/library/domain/creators';
import { prepareInspectorFieldContext, resolveInspectorFieldValue, EXTRA_FIELD_FALLBACKS, type PreparedInspectorFieldContext } from '@/features/library/domain/metadata/field-schema';
import { asRecord, isRecord, toSafeString } from '@/features/library/domain/type-guards';

export { buildStructuredCreatorsFromAuthors, EXTRA_FIELD_FALLBACKS };
export type { DiffStatus, DuplicateGroupMergeDraft, FieldOptionValue, ItemFieldDiff };

export interface MergeFieldDefinition { key: string; label: string; category: 'core' | 'details' | 'identifiers' | 'publishing'; description?: string; }

const MERGEABLE_FIELDS: MergeFieldDefinition[] = [
  { key: 'itemType', label: 'Item Type', category: 'core' }, { key: 'title', label: 'Title', category: 'core' },
  { key: 'authors', label: 'Authors', category: 'core' }, { key: 'year', label: 'Publication Year', category: 'core' },
  { key: 'publicationTitle', label: 'Publication / Journal', category: 'core' }, { key: 'doi', label: 'DOI', category: 'core' },
  { key: 'arxivId', label: 'arXiv ID', category: 'core' }, { key: 'abstract', label: 'Abstract', category: 'details' },
  { key: 'volume', label: 'Volume', category: 'details' }, { key: 'issue', label: 'Issue', category: 'details' },
  { key: 'pages', label: 'Pages', category: 'details' }, { key: 'publisher', label: 'Publisher', category: 'details' },
  { key: 'place', label: 'Place of Publication', category: 'details' }, { key: 'publicationDate', label: 'Publication Date', category: 'details' },
  { key: 'url', label: 'URL', category: 'identifiers' }, { key: 'openAccessPdfUrl', label: 'Open Access PDF URL', category: 'identifiers' },
  { key: 'isbn', label: 'ISBN', category: 'identifiers' }, { key: 'issn', label: 'ISSN', category: 'identifiers' },
  { key: 'pmid', label: 'PMID', category: 'identifiers' }, { key: 'citationKey', label: 'Citation Key', category: 'identifiers' },
  { key: 'language', label: 'Language', category: 'publishing' }, { key: 'series', label: 'Series', category: 'publishing' },
  { key: 'seriesTitle', label: 'Series Title', category: 'publishing' }, { key: 'seriesNumber', label: 'Series Number', category: 'publishing' },
  { key: 'rights', label: 'Rights / License', category: 'publishing' }, { key: 'extra', label: 'Extra Notes / BibTeX Extra', category: 'publishing' },
];

const IDENTIFIER_SCHEMA_KEYS = new Set<string>([
  'doi', 'isbn', 'issn', 'pmid', 'pmcid', 'arxivid', 'archiveid', 'url', 'openaccesspdfurl',
  'citationkey', 'callnumber', 'patentnumber', 'applicationnumber', 'docketnumber', 'publiclawnumber', 'reportnumber', 'billnumber', 'documentnumber',
]);

function inferMergeFieldCategory(fieldKey: string): 'core' | 'details' | 'identifiers' | 'publishing' {
  const lower = fieldKey.toLowerCase();
  return IDENTIFIER_SCHEMA_KEYS.has(lower) ? 'identifiers' : /series|archive|catalog|^(language|rights|license)$/.test(lower) ? 'publishing' : 'details';
}

export function getMergeableFieldsForTypes(itemTypes?: readonly (string | undefined | null)[]): MergeFieldDefinition[] {
  if (!itemTypes || itemTypes.length === 0) return MERGEABLE_FIELDS;
  const seenKeys = new Set<string>([...MERGEABLE_FIELDS.map((f) => f.key.toLowerCase()), 'abstractnote', 'date']);
  const extraFieldDefs: MergeFieldDefinition[] = [];
  for (const rawType of itemTypes) {
    if (!rawType) continue;
    for (const f of getItemTypeDefinition(rawType)?.fields || []) {
      const key = f.field;
      const lower = key.toLowerCase();
      if (!key || seenKeys.has(lower) || lower === 'title' || lower === 'extra') continue;
      seenKeys.add(lower);
      extraFieldDefs.push({ key, label: f.label || key, category: inferMergeFieldCategory(key) });
    }
  }
  if (extraFieldDefs.length === 0) return MERGEABLE_FIELDS;
  const extraField = MERGEABLE_FIELDS.find((f) => f.key === 'extra');
  return [...MERGEABLE_FIELDS.filter((f) => f.key !== 'extra'), ...extraFieldDefs, ...(extraField ? [extraField] : [])];
}

export interface MergeInspectionResult { masterItemId: string; fields: ItemFieldDiff[]; hasConflicts: boolean; conflictCount: number; identicalCount: number; missingInMasterCount: number; }

export function isFieldEmpty(val: unknown): boolean {
  return !isValidValue(val) || (typeof val === 'number' && val === 0) || (Array.isArray(val) && !val.some((v) => isValidValue(v)));
}

export function resolveItemFieldValue(item: Item | Record<string, unknown> | undefined, key: string, precomputedContext?: PreparedInspectorFieldContext | null): unknown {
  const rawItem: unknown = item;
  if (!isRecord(rawItem)) return undefined;
  const rec = rawItem;
  const direct = rec[key];
  const ef = asRecord(rec.extraFields);

  if (key === 'authors') {
    if (!isFieldEmpty(rec.authors)) return rec.authors;
    const creators = rec.creators ?? ef?.creators;
    return !isFieldEmpty(creators) ? creators : direct;
  }
  if (key === 'creators') return !isFieldEmpty(direct) ? direct : ef?.creators;
  if (key === 'year') {
    if (!isFieldEmpty(direct)) return direct;
    const derivedDate = getItemDisplayDate(rec);
    return typeof derivedDate === 'number' ? derivedDate : direct;
  }
  if (key === 'title') return getItemDisplayTitle(rec) || direct;
  if (key === 'publicationTitle') {
    if (!isFieldEmpty(direct)) return direct;
    const derivedVenue = getPublicationVenue(rec);
    if (derivedVenue) return derivedVenue;
  }
  if (key === 'extra') return !isFieldEmpty(direct) ? direct : ef?.extra;
  if (key === 'arxivId') {
    const rawArxiv = direct || ef?.arxivId || ef?.archiveID || ef?.archiveId || resolveInspectorFieldValue(rec, 'arxivId', precomputedContext);
    if (!isFieldEmpty(rawArxiv)) {
      return toSafeString(rawArxiv, '').replace(/^arxiv:\s*/i, '').replace(/\s*\[.*?\]\s*$/, '').trim();
    }
  }

  const inspectorResolved = resolveInspectorFieldValue(rec, key === 'abstract' ? 'abstractNote' : key, precomputedContext);
  if (!isFieldEmpty(inspectorResolved)) return inspectorResolved;
  if (!isFieldEmpty(direct)) return direct;
  if (ef && !isFieldEmpty(ef[key])) return ef[key];

  for (const alias of EXTRA_FIELD_FALLBACKS[key] ?? []) {
    if (!isFieldEmpty(rec[alias])) return rec[alias];
    if (ef && !isFieldEmpty(ef[alias])) return ef[alias];
  }
  return direct;
}

function extractCreatorObjectName(obj: Record<string, unknown>, fallback: unknown): string {
  const first = toSafeString(obj.firstName || obj.given, '');
  const last = toSafeString(obj.lastName || obj.family, '');
  const fullName = [first, last].filter(Boolean).join(' ');
  if (fullName) return fullName;
  const directFull = toSafeString(obj.fullName, '');
  if (directFull) return directFull;
  const directName = toSafeString(obj.name, '');
  if (directName) return directName;
  return JSON.stringify(fallback);
}

const UNORDERED_SET_FIELD_KEYS = new Set<string>(['tags', 'collections', 'collectionIds', 'keywords']);

export function normalizeCompareValue(val: unknown, fieldKey?: string): string {
  if (isFieldEmpty(val)) return '';
  if (Array.isArray(val)) {
    const normalizedItems = val
      .filter((x) => isValidValue(x))
      .map((x) =>
        isRecord(x)
          ? extractCreatorObjectName(x, x).trim().toLowerCase()
          : Array.isArray(x)
            ? JSON.stringify(x).trim().toLowerCase()
            : toSafeString(x, '').trim().toLowerCase(),
      );
    if (fieldKey && UNORDERED_SET_FIELD_KEYS.has(fieldKey)) normalizedItems.sort();
    return normalizedItems.join(';');
  }
  if (typeof val === 'object' && val !== null) {
    return JSON.stringify(val).trim().toLowerCase();
  }
  return toSafeString(val, '').trim().toLowerCase();
}

function formatFieldValueDisplay(_key: string, value: unknown): string {
  if (isFieldEmpty(value)) return '- (Empty)';
  if (Array.isArray(value)) {
    const validItems = value.filter((v) => isValidValue(v));
    if (validItems.length === 0) return '- (Empty)';
    return validItems
      .map((item) =>
        typeof item === 'string'
          ? item
          : isRecord(item)
            ? extractCreatorObjectName(item, item)
            : Array.isArray(item)
              ? JSON.stringify(item)
              : toSafeString(item, ''),
      )
      .join(', ');
  }
  return typeof value === 'object' && value !== null ? JSON.stringify(value) : toSafeString(value, '');
}

type MasterSelectionStrategy = 'smart' | 'most-complete' | 'oldest' | 'newest';

function parseItemTimestamp(item: Item | Record<string, unknown>): number | null {
  const rawItem: unknown = item;
  if (!isRecord(rawItem)) return null;
  const raw = rawItem.createdAt || rawItem.dateAdded || rawItem.updatedAt;
  if (typeof raw === 'string' && raw.trim()) {
    const ts = Date.parse(raw);
    if (!Number.isNaN(ts)) return ts;
  } else if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  return null;
}

const selectByTimestampOrder = (items: readonly Item[], mode: 'oldest' | 'newest'): string => {
  let chosen = items[0];
  let chosenTs = parseItemTimestamp(chosen);
  for (let i = 1; i < items.length; i++) {
    const candidate = items[i];
    const ts = parseItemTimestamp(candidate);
    if (ts !== null && (chosenTs === null || (mode === 'oldest' && ts < chosenTs) || (mode === 'newest' && ts > chosenTs))) {
      chosen = candidate;
      chosenTs = ts;
    }
  }
  return chosen.id;
};

const ITEM_TYPE_QUALITY_WEIGHT: Readonly<Record<string, number>> = {
  journalArticle: 40, conferencePaper: 40, book: 40, bookSection: 40, preprint: -15, document: -15,
};

const selectMostCompleteMasterItem = (items: readonly Item[]): string => {
  let bestId = items[0].id, bestScore = -Infinity, bestTs: number | null = null;
  const effectiveFields = getMergeableFieldsForTypes(items.map((i) => i.itemType));
  const emptyRec: Record<string, unknown> = {};
  for (const item of items) {
    const rawItem: unknown = item;
    const rec: Record<string, unknown> = isRecord(rawItem) ? rawItem : emptyRec;
    const itemCtx = prepareInspectorFieldContext(item);
    const isRetracted = rec.isRetracted === true || rec.retractionStatus === 'retracted';
    const itemType = (item.itemType || 'journalArticle').trim();
    const doi = toSafeString(resolveItemFieldValue(rec, 'doi', itemCtx), '').trim();
    const populatedFieldsCount = effectiveFields.reduce((acc, field) => acc + (isFieldEmpty(resolveItemFieldValue(rec, field.key, itemCtx)) ? 0 : 1), 0);
    const score = (isRetracted ? -500 : 0) + (ITEM_TYPE_QUALITY_WEIGHT[itemType] ?? 0) + (doi ? (/10\.48550\/arxiv/i.test(doi) ? 10 : 35) : 0) +
      5 * populatedFieldsCount + 8 * (Array.isArray(item.attachments) ? item.attachments.length : 0) + 4 * (Array.isArray(item.notes) ? item.notes.length : 0);
    const ts = parseItemTimestamp(rec);
    if (score > bestScore || (score === bestScore && ts !== null && (bestTs === null || ts < bestTs))) {
      bestScore = score; bestId = item.id; bestTs = ts;
    }
  }
  return bestId;
};

const MASTER_SELECTION_STRATEGIES: Readonly<Record<MasterSelectionStrategy, (items: readonly Item[]) => string>> = {
  oldest: (items) => selectByTimestampOrder(items, 'oldest'), newest: (items) => selectByTimestampOrder(items, 'newest'),
  'most-complete': selectMostCompleteMasterItem, smart: selectMostCompleteMasterItem,
};

export function selectBestMasterItemId(items: readonly Item[], strategy: MasterSelectionStrategy = 'smart'): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0].id;
  return (MASTER_SELECTION_STRATEGIES[strategy] ?? MASTER_SELECTION_STRATEGIES['most-complete'])(items);
}

const PREPRINT_VENUE_RE = /^(arxiv|biorxiv|medrxiv|chemrxiv|ssrn|research square|preprints\.org|hal|osf preprints)\b/i;
const SUSPICIOUS_TITLE_RE = /\.(pdf|docx?|txt|pptx?|xlsx?)$|^(untitled|unknown|new item|document|uploaded document|microsoft word|pii:|doi:|arxiv:|https?:\/\/|10\.\d{4,9}\/)/i;

function scoreCreatorEntries(val: unknown): { count: number; rich: number } {
  const tokens: string[] = [];
  let rich = 0;
  if (Array.isArray(val)) {
    for (const c of val) {
      if (typeof c === 'string') tokens.push(c.trim());
      else if (isRecord(c)) {
        if (c.orcid || c.ORCID) rich += 2;
        tokens.push(extractCreatorObjectName(c, c).trim());
      }
    }
  } else if (typeof val === 'string') {
    tokens.push(...val.split(/[;\n]+|,\s*(?=[A-Z])/).map((s) => s.trim()));
  }
  const valid = tokens.filter(Boolean);
  for (const t of valid) {
    const parts = t.includes(',') ? t.split(',').map((p) => p.trim()).reverse().filter(Boolean) : t.split(/\s+/).filter(Boolean);
    if (parts.length >= 2 && parts.slice(0, -1).some((p) => p.replace(/[^A-Za-z\u00C0-\u024F]/g, '').length >= 2 && !/^[A-Z]\.?$/.test(p))) rich++;
  }
  return { count: valid.length, rich };
}

function isSuspiciousOrAbbreviatedTitle(s: string): boolean {
  const t = s.trim();
  return !t || SUSPICIOUS_TITLE_RE.test(t) || /\.\.\.$|…$/.test(t) || (t === t.toUpperCase() && /[A-Z]/.test(t)) || (!t.includes(' ') && ((t.match(/_/g) || []).length >= 3 || /\d{4}\.\d{4,5}(?:v\d+)?/i.test(t)));
}

export function selectRecommendedFieldValue(fieldKey: string, masterVal: unknown, allItems: readonly Item[]): unknown {
  const candidateVals = allItems.map((item) => resolveItemFieldValue(item, fieldKey)).filter((val) => !isFieldEmpty(val));
  let bestVal: unknown = !isFieldEmpty(masterVal) ? masterVal : candidateVals[0];
  if (candidateVals.length <= 1) return bestVal;

  for (const candVal of candidateVals) {
    if (candVal === bestVal) continue;
    const bestStr = toSafeString(bestVal, '').trim();
    const candStr = toSafeString(candVal, '').trim();
    if (fieldKey === 'doi') {
      if (/10\.48550\/arxiv/i.test(bestStr) && !/10\.48550\/arxiv/i.test(candStr)) bestVal = candVal;
    } else if (fieldKey === 'publicationTitle' || fieldKey === 'journalAbbreviation' || fieldKey === 'publisher') {
      const bestPre = PREPRINT_VENUE_RE.test(bestStr);
      const candPre = PREPRINT_VENUE_RE.test(candStr);
      if ((bestPre && !candPre) || (bestPre === candPre && candStr.length > bestStr.length)) bestVal = candVal;
    } else if (fieldKey === 'authors' || fieldKey === 'creators') {
      const b = scoreCreatorEntries(bestVal);
      const c = scoreCreatorEntries(candVal);
      if (c.count > b.count || (c.count === b.count && c.rich > b.rich)) bestVal = candVal;
    } else if (fieldKey === 'publicationDate' || fieldKey === 'date') {
      const rank = (s: string) => (/^\d{4}-\d{2}-\d{2}/.test(s) ? 3 : /^\d{4}-\d{2}$/.test(s) ? 2 : /\b(1\d{3}|20\d{2})\b/.test(s) ? 1 : 0);
      if (rank(candStr) > rank(bestStr) || (rank(candStr) === rank(bestStr) && candStr.length > bestStr.length)) bestVal = candVal;
    } else if (['abstract', 'abstractNote', 'title', 'shortTitle', 'bookTitle', 'proceedingsTitle', 'conferenceName'].includes(fieldKey)) {
      const isTitle = fieldKey !== 'abstract' && fieldKey !== 'abstractNote';
      const bestBad = isTitle && isSuspiciousOrAbbreviatedTitle(bestStr);
      const candBad = isTitle && isSuspiciousOrAbbreviatedTitle(candStr);
      if ((bestBad && !candBad) || (bestBad === candBad && candStr.length > bestStr.length)) bestVal = candVal;
    } else if (fieldKey === 'itemType') {
      if ((bestStr === 'preprint' || bestStr === 'document') && candStr !== 'preprint' && candStr !== 'document') bestVal = candVal;
    } else if (Array.isArray(candVal) && Array.isArray(bestVal)) {
      if (candVal.length > bestVal.length) bestVal = candVal;
    } else if (candStr.length > bestStr.length) {
      bestVal = candVal;
    }
  }
  return bestVal;
}

export function inspectItemDifferences(items: Item[], masterId: string, customFields?: MergeFieldDefinition[]): MergeInspectionResult {
  const effectiveFields = customFields ?? getMergeableFieldsForTypes(items.map((i) => i.itemType));
  const masterItem = items.find((p) => p.id === masterId) || items[0];
  const itemContexts = new Map<string, PreparedInspectorFieldContext | null>();
  for (const it of items) if (it?.id) itemContexts.set(it.id, prepareInspectorFieldContext(it));
  const masterCtx = masterItem ? itemContexts.get(masterItem.id) ?? prepareInspectorFieldContext(masterItem) : null;

  let conflictCount = 0;
  let identicalCount = 0;
  let missingInMasterCount = 0;

  const fields: ItemFieldDiff[] = effectiveFields.map((field) => {
    const rawMaster = resolveItemFieldValue(masterItem, field.key, masterCtx);
    const normMaster = normalizeCompareValue(rawMaster, field.key);
    const uniqueNormalized = new Set<string>();
    let anyEmptyCandidate = false;

    const options: FieldOptionValue[] = items.map((item, idx) => {
      const rawVal = resolveItemFieldValue(item, field.key, itemContexts.get(item.id));
      const isEmpty = isFieldEmpty(rawVal);
      const effectiveRawVal = isEmpty ? (Array.isArray(rawVal) ? [] : undefined) : rawVal;
      const displayVal = formatFieldValueDisplay(field.key, effectiveRawVal);
      const isMaster = item.id === masterItem.id;
      const normVal = normalizeCompareValue(effectiveRawVal, field.key);
      if (normVal) uniqueNormalized.add(normVal);
      else if (!isMaster) anyEmptyCandidate = true;
      return {
        itemId: item.id, itemTitle: item.title || `Record ${idx + 1}`, isMaster,
        rawValue: effectiveRawVal, displayValue: displayVal, isEmpty, sourceItemIndex: idx,
        value: effectiveRawVal, formattedDisplay: displayVal,
      };
    });

    const masterOption = options.find((o) => o.itemId === masterItem.id) || options[0];
    const nonMasterOptions = options.filter((o) => o.itemId !== masterItem.id);
    const k = uniqueNormalized.size;
    const hasConflict = k > 0 && (!normMaster || k > 1);
    const status: DiffStatus = k === 0 ? 'IDENTICAL' : !normMaster ? 'MISSING_IN_MASTER' : k > 1 ? 'CONFLICT' : anyEmptyCandidate ? 'MISSING_IN_CANDIDATE' : 'IDENTICAL';
    if (hasConflict) conflictCount++;
    if (status === 'IDENTICAL') identicalCount++;
    if (status === 'MISSING_IN_MASTER') missingInMasterCount++;

    let recommendedItemId = masterItem.id;
    if (hasConflict || status === 'MISSING_IN_MASTER') {
      const recVal = selectRecommendedFieldValue(field.key, masterOption?.rawValue, items);
      const recNorm = normalizeCompareValue(recVal, field.key);
      const matchedOpt = options.find((opt) => !opt.isEmpty && (opt.rawValue === recVal || normalizeCompareValue(opt.rawValue, field.key) === recNorm));
      if (matchedOpt) recommendedItemId = matchedOpt.itemId;
    }
    const recommendedOption = options.find((o) => o.itemId === recommendedItemId);
    return {
      key: field.key, label: field.label, category: field.category, status, hasConflict, options,
      masterValue: masterOption, recommendedItemId, recommendedValue: recommendedOption?.rawValue, candidateValue: nonMasterOptions[0]?.rawValue,
    };
  });

  return { masterItemId: masterItem?.id || masterId, fields, hasConflicts: conflictCount > 0, conflictCount, identicalCount, missingInMasterCount };
}
