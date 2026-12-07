import type {
  DuplicateGroupMergeDraft,
  FieldOptionValue,
  Item,
  ItemFieldDiff,
} from '@/features/library/types/core.types';
import { getPrimaryCreatorType } from '@/features/library/domain/metadata/item-type-registry';
import { isValidValue, normalizeTags } from '@/features/library/domain/metadata/sanitizers';
import { splitAuthorString, buildStructuredCreatorsFromAuthors } from '@/features/library/domain/creators';
import {
  prepareInspectorFieldContext,
  MULTI_KEY_SYNC_SETTERS,
} from '@/features/library/domain/metadata/field-schema';
import {
  inspectItemDifferences,
  isFieldEmpty,
  normalizeCompareValue,
  resolveItemFieldValue,
  type MergeInspectionResult,
} from './diff-engine';
import {
  asRecord,
  getArrayField,
  getStringField,
  isRecord,
  toSafeString,
} from '@/features/library/domain/type-guards';

export function mergeItemExtraFields(
  items: readonly Item[],
  masterItemId: string,
  fieldOverrides?: Record<string, unknown>,
  customFieldTexts?: Record<string, string>,
): string {
  if (items.length === 0) return '';
  const master = items.find((i) => i.id === masterItemId) || items[0];
  const orderedItems = [master, ...items.filter((i) => i.id !== master.id)];
  const lines: string[] = [];
  const seenNormalizedLines = new Set<string>();
  const existingTexIds = new Set<string>();
  const emptyRec: Record<string, unknown> = {};
  const masterCtx = prepareInspectorFieldContext(master);
  const rawMaster: unknown = master;
  const masterRec: Record<string, unknown> = isRecord(rawMaster) ? rawMaster : emptyRec;
  const masterEf = asRecord(masterRec.extraFields) ?? emptyRec;

  const resolveEffectiveTopLevelOrOverride = (key: string, fallbackVal: unknown): unknown => {
    if (customFieldTexts && key in customFieldTexts && customFieldTexts[key] !== undefined) return customFieldTexts[key];
    if (fieldOverrides && key in fieldOverrides && fieldOverrides[key] !== undefined) return fieldOverrides[key];
    return fallbackVal;
  };

  const rawMasterCiteKey = toSafeString(resolveItemFieldValue(masterRec, 'citationKey', masterCtx), '').trim();
  const effectiveMasterCiteKey = toSafeString(resolveEffectiveTopLevelOrOverride('citationKey', rawMasterCiteKey), '').trim();
  if (rawMasterCiteKey && rawMasterCiteKey !== effectiveMasterCiteKey) existingTexIds.add(rawMasterCiteKey);

  const hasMap: Record<string, boolean> = {
    pmid: isValidValue(resolveEffectiveTopLevelOrOverride('pmid', resolveItemFieldValue(masterRec, 'pmid', masterCtx))),
    pmcid: isValidValue(resolveEffectiveTopLevelOrOverride('pmcid', masterRec.pmcid ?? masterEf.pmcid ?? resolveItemFieldValue(masterRec, 'pmcid', masterCtx))),
    originaldate: isValidValue(resolveEffectiveTopLevelOrOverride('originalDate', masterRec.originalDate ?? masterEf.originalDate ?? resolveItemFieldValue(masterRec, 'originalDate', masterCtx))),
    doi: isValidValue(resolveEffectiveTopLevelOrOverride('doi', resolveItemFieldValue(masterRec, 'doi', masterCtx))),
    isbn: isValidValue(resolveEffectiveTopLevelOrOverride('isbn', resolveItemFieldValue(masterRec, 'isbn', masterCtx))),
    issn: isValidValue(resolveEffectiveTopLevelOrOverride('issn', resolveItemFieldValue(masterRec, 'issn', masterCtx))),
  };
  const effectiveArxivId = toSafeString(resolveEffectiveTopLevelOrOverride('arxivId', resolveItemFieldValue(masterRec, 'arxivId', masterCtx)), '')
    .replace(/^arxiv:\s*/i, '').replace(/\s*\[.*?\]\s*$/, '').replace(/v\d+$/i, '').trim().toLowerCase();
  const seenKeys = new Set<string>();

  const addLine = (rawLine: string, isMasterItem = true) => {
    const trimmed = rawLine.trim();
    if (!trimmed) return;
    const texIdsMatch = trimmed.match(/^tex\.ids\s*[:=]\s*(.+)$/i);
    if (texIdsMatch?.[1]) {
      for (const token of texIdsMatch[1].split(/[,;\s]+/)) {
        const cleanToken = token.trim();
        if (cleanToken && cleanToken !== effectiveMasterCiteKey) existingTexIds.add(cleanToken);
      }
      return;
    }
    const kvMatch = trimmed.match(/^([A-Za-z_][A-Za-z0-9._\s-]{0,40}?)\s*:\s*(.+)$/);
    if (kvMatch) {
      const rawKey = kvMatch[1].trim().toLowerCase().replace(/[\s_-]+/g, '');
      const canonicalKey = rawKey === 'arxivid' || rawKey === 'archiveid' ? 'arxiv' : rawKey;
      const lineVal = kvMatch[2].trim();
      if (!isMasterItem) {
        if ((canonicalKey in hasMap || canonicalKey === 'arxiv') && (seenKeys.has(rawKey) || seenKeys.has(canonicalKey))) return;
        if (canonicalKey in hasMap) {
          if (hasMap[canonicalKey]) return;
          hasMap[canonicalKey] = true;
        } else if (canonicalKey === 'arxiv') {
          const cleanLineArxiv = lineVal.replace(/^arxiv:\s*/i, '').replace(/\s*\[.*?\]\s*$/, '').replace(/v\d+$/i, '').trim().toLowerCase();
          if (effectiveArxivId && cleanLineArxiv && cleanLineArxiv !== effectiveArxivId) return;
        }
      }
      seenKeys.add(rawKey);
      seenKeys.add(canonicalKey);
    }
    const norm = trimmed.toLowerCase().replace(/\s*:\s*/g, ': ').replace(/\s+/g, ' ');
    if (!seenNormalizedLines.has(norm)) { seenNormalizedLines.add(norm); lines.push(trimmed); }
  };

  for (const item of orderedItems) {
    const isMasterItem = item.id === master.id;
    const rawItem: unknown = item;
    const rec: Record<string, unknown> = isRecord(rawItem) ? rawItem : emptyRec;
    const itemCtx = isMasterItem ? masterCtx : prepareInspectorFieldContext(item);
    const ef = asRecord(rec.extraFields) ?? emptyRec;
    const rawExtra = typeof rec.extra === 'string' && rec.extra.trim() ? rec.extra : typeof ef.extra === 'string' && ef.extra.trim() ? ef.extra : '';
    if (rawExtra) for (const line of rawExtra.split(/\r?\n/)) addLine(line, isMasterItem);

    if (isMasterItem || !hasMap.pmid) {
      const pmid = isMasterItem ? resolveEffectiveTopLevelOrOverride('pmid', resolveItemFieldValue(rec, 'pmid', itemCtx)) : resolveItemFieldValue(rec, 'pmid', itemCtx);
      if (typeof pmid === 'string' && isValidValue(pmid)) { addLine(`PMID: ${pmid.trim()}`, true); hasMap.pmid = true; }
    }
    if (isMasterItem || !hasMap.pmcid) {
      const pmcid = isMasterItem ? resolveEffectiveTopLevelOrOverride('pmcid', rec.pmcid ?? ef.pmcid) : (rec.pmcid ?? ef.pmcid);
      if (typeof pmcid === 'string' && isValidValue(pmcid)) { addLine(`PMCID: ${pmcid.trim()}`, true); hasMap.pmcid = true; }
    }
    if (isMasterItem || !hasMap.originaldate) {
      const origDate = isMasterItem ? resolveEffectiveTopLevelOrOverride('originalDate', rec.originalDate ?? ef.originalDate) : (rec.originalDate ?? ef.originalDate);
      if (typeof origDate === 'string' && isValidValue(origDate)) { addLine(`Original Date: ${origDate.trim()}`, true); hasMap.originaldate = true; }
    }
    if (!isMasterItem) {
      const altCiteKey = toSafeString(resolveItemFieldValue(rec, 'citationKey', itemCtx), '').trim();
      if (altCiteKey && altCiteKey !== effectiveMasterCiteKey) existingTexIds.add(altCiteKey);
    }
  }
  if (existingTexIds.size > 0) lines.push(`tex.ids: ${Array.from(existingTexIds).join(', ')}`);
  return lines.join('\n');
}

export interface AggregatedAssetsSummary {
  totalFiles: number; fileList: unknown[]; attachments: unknown[];
  uniqueAttachmentCount: number; duplicateAttachmentCount: number; totalAnnotationCount: number;
  totalNotes: number; noteCount: number; notes: unknown[];
  totalTags: number; tags: string[]; totalCollections: number; collectionCount: number; collections: string[];
  combinedTags: string[]; combinedCollectionIds: string[]; attachmentCount: number; notesCount: number;
}
export type { DuplicateGroupMergeDraft };

export function createInitialDuplicateGroupMergeDraft(recommendedMasterId: string): DuplicateGroupMergeDraft {
  return { selectedMasterId: recommendedMasterId, fieldOverrides: {}, showConflictsOnly: false };
}

export function computeDuplicateSetKey(items: readonly Item[]): string {
  if (!items || items.length === 0) return '__empty__';
  return items.map((i) => i.id).filter((id): id is string => Boolean(id)).sort().join('::') || '__empty__';
}

export function getDeterministicDuplicateGroupKey(group: { key?: string | null; items?: readonly Item[] | null }): string {
  if (group.items && group.items.length > 0) {
    const setKey = computeDuplicateSetKey(group.items);
    if (setKey !== '__empty__') return setKey;
  }
  return group.key || '__empty__';
}

export function aggregateItemAssets(items: readonly Item[]): AggregatedAssetsSummary {
  const rawTags: unknown[] = [];
  const colSet = new Set<string>();
  const uniqueAttachments: unknown[] = [];
  const seenAttachmentKeys = new Set<string>();
  const notesList: unknown[] = [];
  let duplicateAttachmentCount = 0;
  let totalAnnotationCount = 0;

  const registerAttachment = (att: unknown) => {
    if (!att) return;
    if (typeof att === 'string') {
      const cleanUrl = att.trim();
      if (!isValidValue(cleanUrl)) return;
      const key = `url:${cleanUrl.toLowerCase()}`;
      if (seenAttachmentKeys.has(key)) { duplicateAttachmentCount++; return; }
      seenAttachmentKeys.add(key);
      uniqueAttachments.push(cleanUrl);
      return;
    }
    if (isRecord(att)) {
      const obj = att;
      if (typeof obj.annotationCount === 'number' && obj.annotationCount > 0) totalAnnotationCount += obj.annotationCount;
      else if (Array.isArray(obj.annotations)) totalAnnotationCount += obj.annotations.length;
      const fileHash = typeof obj.fileHash === 'string' && obj.fileHash.trim() ? obj.fileHash.trim().toLowerCase() : typeof obj.sha256 === 'string' && obj.sha256.trim() ? obj.sha256.trim().toLowerCase() : '';
      const fileUrl = typeof obj.url === 'string' && obj.url.trim() ? obj.url.trim().toLowerCase() : typeof obj.fileUrl === 'string' && obj.fileUrl.trim() ? obj.fileUrl.trim().toLowerCase() : '';
      const dedupKey = fileHash ? `hash:${fileHash}` : fileUrl ? `url:${fileUrl}` : '';
      if (dedupKey) {
        if (seenAttachmentKeys.has(dedupKey)) { duplicateAttachmentCount++; return; }
        seenAttachmentKeys.add(dedupKey);
      }
      uniqueAttachments.push(att);
    }
  };

  for (const it of items) {
    if (Array.isArray(it.tags)) rawTags.push(...it.tags);
    else if (typeof it.tags === 'string') rawTags.push(it.tags);
    const singleColId = getStringField(it, 'collectionId');
    if (singleColId && isValidValue(singleColId)) colSet.add(singleColId.trim());
    if (Array.isArray(it.collectionIds)) it.collectionIds.forEach((c: unknown) => { if (typeof c === 'string' && isValidValue(c)) colSet.add(c.trim()); });
    if (Array.isArray(it.collections)) {
      it.collections.forEach((c: unknown) => {
        if (isRecord(c) && typeof c.id === 'string' && isValidValue(c.id)) colSet.add(c.id.trim());
        else if (typeof c === 'string' && isValidValue(c)) colSet.add(c.trim());
      });
    }
    if (Array.isArray(it.attachments)) it.attachments.forEach((att) => registerAttachment(att));
    else {
      const pdfUrl = getStringField(it, 'pdfUrl') || getStringField(it, 'fileUrl');
      if (pdfUrl && isValidValue(pdfUrl)) registerAttachment(pdfUrl);
    }
    if (Array.isArray(it.notes)) notesList.push(...it.notes);
  }

  const tags = normalizeTags(rawTags);
  const collections = Array.from(colSet);
  return {
    totalFiles: uniqueAttachments.length, fileList: uniqueAttachments, attachments: uniqueAttachments,
    uniqueAttachmentCount: uniqueAttachments.length, duplicateAttachmentCount, totalAnnotationCount,
    totalNotes: notesList.length, noteCount: notesList.length, notes: notesList,
    totalTags: tags.length, tags, totalCollections: collections.length, collectionCount: collections.length, collections,
    combinedTags: tags, combinedCollectionIds: collections, attachmentCount: uniqueAttachments.length, notesCount: notesList.length,
  };
}

const SKIP_SYNC_KEYS = new Set(['extraFields', 'extra', 'authors', 'creators', 'contributors', 'tags', 'collections', 'collectionIds']);

export function resolveDuplicateMergeFieldOverrides(
  items: readonly Item[],
  masterId: string,
  fieldOverrides: Record<string, unknown> = {},
  options?: { inspection?: MergeInspectionResult; includeUnchangedMasterFields?: boolean; customFieldTexts?: Record<string, string>; explicitUserSelectionsOnly?: boolean },
): Record<string, unknown> {
  const masterItem = items.find((i) => i.id === masterId) || items[0];
  const orderedItems = masterItem ? [masterItem, ...items.filter((i) => i.id !== masterItem.id)] : [...items];
  const inspection = options?.inspection ?? inspectItemDifferences([...items], masterId);
  const includeMasterDefaults = Boolean(options?.includeUnchangedMasterFields);
  const explicitOnly = Boolean(options?.explicitUserSelectionsOnly);
  const itemTypes = Array.from(new Set(items.map((i) => i.itemType).filter(Boolean)));
  const hasTypeMismatch = itemTypes.length > 1;
  const effectiveItemType = getStringField(fieldOverrides, 'itemType') || masterItem?.itemType || 'journalArticle';
  const out: Record<string, unknown> = {};

  if (!explicitOnly) {
    for (const field of inspection.fields) {
      if (field.status === 'MISSING_IN_MASTER' && field.recommendedValue !== undefined && !(field.key in fieldOverrides)) out[field.key] = field.recommendedValue;
      else if (includeMasterDefaults && !(field.key in fieldOverrides) && field.masterValue?.rawValue !== undefined) out[field.key] = field.masterValue.rawValue;
    }
    for (const candidateKey of ['pmcid', 'arxivId', 'university', 'institution'] as const) {
      if (candidateKey in out || candidateKey in fieldOverrides) continue;
      const masterVal = masterItem ? resolveItemFieldValue(masterItem, candidateKey) : undefined;
      if (!isFieldEmpty(masterVal)) { if (includeMasterDefaults) out[candidateKey] = masterVal; continue; }
      for (const it of orderedItems) {
        if (it.id === masterItem?.id) continue;
        const val = resolveItemFieldValue(it, candidateKey);
        if (!isFieldEmpty(val)) { out[candidateKey] = val; break; }
      }
    }
  }

  for (const [k, v] of Object.entries(fieldOverrides)) {
    if (v === null) {
      if (inspection.fields.find((f) => f.key === k)?.status === 'MISSING_IN_MASTER') delete out[k];
      else out[k] = k === 'year' ? null : '';
    } else if (v !== undefined) {
      out[k] = k === 'year' && typeof v === 'string' && v.trim() === '' ? null : v;
    }
  }
  if (options?.customFieldTexts) {
    for (const [k, v] of Object.entries(options.customFieldTexts)) {
      if (v !== undefined) out[k] = k === 'year' && typeof v === 'string' && v.trim() === '' ? null : v;
    }
  }

  const primaryRole = (getPrimaryCreatorType(effectiveItemType) || 'author').toLowerCase();
  const extractItemRawCreators = (it?: Item): Array<Record<string, unknown>> => {
    if (!it) return [];
    const itEf = asRecord(it.extraFields);
    const efCreators = getArrayField(itEf, 'creators');
    const raw: unknown[] =
      Array.isArray(it.creators) && it.creators.length > 0 ? it.creators :
      efCreators && efCreators.length > 0 ? efCreators :
      Array.isArray(it.contributors) && it.contributors.length > 0 ? it.contributors : [];
    return raw.filter(isRecord);
  };
  const getCreatorDedupKey = (c: Record<string, unknown>): string => {
    const role = toSafeString(c.creatorType ?? c.role, 'author').trim().toLowerCase();
    const first = toSafeString(c.firstName ?? c.given, '').trim();
    const last = toSafeString(c.lastName ?? c.family, '').trim();
    const fallbackFull = [first, last].filter(Boolean).join(' ');
    const full = (toSafeString(c.fullName ?? c.name, '') || fallbackFull).trim().toLowerCase();
    return `${role}:${full}`;
  };
  const isSecondaryCreator = (c: Record<string, unknown>): boolean => {
    const role = toSafeString(c.creatorType ?? c.role, 'author').trim().toLowerCase();
    return Boolean(role && role !== 'author' && role !== primaryRole);
  };

  if ('authors' in out) {
    const rawAuthorsVal = out.authors;
    if (isFieldEmpty(rawAuthorsVal)) {
      out.authors = [];
      if (!('creators' in fieldOverrides)) out.creators = [];
      if (!('contributors' in fieldOverrides)) out.contributors = [];
    } else {
      const chosenAuthorsNorm = normalizeCompareValue(rawAuthorsVal, 'authors');
      const donorItem = orderedItems.find((it) => normalizeCompareValue(Array.isArray(it.authors) && it.authors.length > 0 ? it.authors : it.creators, 'authors') === chosenAuthorsNorm);
      const donorCreators = extractItemRawCreators(donorItem);
      const baseCreators = donorCreators.length > 0 ? donorCreators.map((c) => ({ ...c })) : buildStructuredCreatorsFromAuthors(rawAuthorsVal);
      const seenKeys = new Set<string>(baseCreators.map(getCreatorDedupKey));
      for (const it of orderedItems) {
        for (const cr of extractItemRawCreators(it)) {
          if (isSecondaryCreator(cr)) {
            const key = getCreatorDedupKey(cr);
            if (!seenKeys.has(key)) { seenKeys.add(key); baseCreators.push({ ...cr }); }
          }
        }
      }
      const structuredCreators = baseCreators.map((c, idx) => ({ ...c, orderIndex: idx }));
      if (!('creators' in fieldOverrides)) out.creators = structuredCreators;
      if (!('contributors' in fieldOverrides)) out.contributors = structuredCreators;
      if (typeof rawAuthorsVal === 'string') out.authors = splitAuthorString(rawAuthorsVal);
    }
  } else if (!explicitOnly && !('creators' in fieldOverrides)) {
    const masterBaseCreators = extractItemRawCreators(masterItem);
    const baseCreators = masterBaseCreators.length > 0 ? masterBaseCreators.map((c) => ({ ...c })) : buildStructuredCreatorsFromAuthors(masterItem?.authors);
    const seenKeys = new Set<string>(baseCreators.map(getCreatorDedupKey));
    let addedSecondary = false;
    for (const it of orderedItems) {
      if (it.id === masterItem?.id) continue;
      for (const cr of extractItemRawCreators(it)) {
        if (isSecondaryCreator(cr)) {
          const key = getCreatorDedupKey(cr);
          if (!seenKeys.has(key)) { seenKeys.add(key); baseCreators.push({ ...cr }); addedSecondary = true; }
        }
      }
    }
    if (addedSecondary) {
      const mergedCreators = baseCreators.map((c, idx) => ({ ...c, orderIndex: idx }));
      out.creators = mergedCreators;
      if (!('contributors' in fieldOverrides)) out.contributors = mergedCreators;
    }
  }

  const masterEf = !explicitOnly ? (asRecord(masterItem?.extraFields) ?? {}) : {};
  const nextExtraFields: Record<string, unknown> = { ...masterEf, ...(asRecord(out.extraFields) ?? {}) };
  let extraFieldsMutated = Boolean(out.extraFields);

  for (const [key, val] of Object.entries({ ...out })) {
    if (SKIP_SYNC_KEYS.has(key)) continue;
    const keyLower = key.toLowerCase();
    const isCleared = val === '' || val === null;
    if (key === 'year' && isCleared) out.year = null;
    const syncTargets = MULTI_KEY_SYNC_SETTERS[keyLower];
    if (syncTargets) {
      for (const targetKey of syncTargets) {
        if (keyLower === 'conferencename' && targetKey === 'publicationTitle' && effectiveItemType === 'conferencePaper') continue;
        if (!(targetKey in out)) out[targetKey] = isCleared ? (targetKey === 'year' ? null : '') : val;
        else if (targetKey === 'year' && out[targetKey] === '') out[targetKey] = null;
        nextExtraFields[targetKey] = isCleared ? null : val;
        extraFieldsMutated = true;
      }
    }
    nextExtraFields[key] = isCleared ? null : val;
    extraFieldsMutated = true;
  }

  const outEf = asRecord(out.extraFields);
  if (outEf) {
    for (const [efKey, efVal] of Object.entries(outEf)) {
      if (SKIP_SYNC_KEYS.has(efKey) || efVal === undefined) continue;
      if (!(efKey in out)) out[efKey] = efVal === '' || efVal === null ? (efKey === 'year' ? null : '') : efVal;
    }
  }

  if ('abstract' in out && out.abstract !== undefined && !('abstractNote' in out)) out.abstractNote = out.abstract;
  if ('abstractNote' in out && out.abstractNote !== undefined && !('abstract' in out)) out.abstract = out.abstractNote;
  if (extraFieldsMutated) out.extraFields = nextExtraFields;
  if (((hasTypeMismatch && !explicitOnly) || includeMasterDefaults) && !out.itemType) out.itemType = effectiveItemType;

  if (!explicitOnly && !('extra' in fieldOverrides) && !(options?.customFieldTexts && 'extra' in options.customFieldTexts)) {
    const mergedExtra = mergeItemExtraFields(items, masterItem?.id || masterId, out, options?.customFieldTexts);
    const masterExtra = typeof masterItem?.extra === 'string' ? masterItem.extra.trim() : typeof masterEf.extra === 'string' ? masterEf.extra.trim() : '';
    if (mergedExtra && (includeMasterDefaults || mergedExtra !== masterExtra)) out.extra = mergedExtra;
  }
  return out;
}

export function extractExplicitUserMergeOverrides(
  items: readonly Item[],
  masterId: string,
  fieldOverrides: Record<string, unknown> = {},
  options?: { inspection?: MergeInspectionResult; customFieldTexts?: Record<string, string> },
): Record<string, unknown> {
  return resolveDuplicateMergeFieldOverrides(items, masterId, fieldOverrides, { ...options, includeUnchangedMasterFields: false, explicitUserSelectionsOnly: true });
}

interface MergeFieldOptionState {
  isExplicitOverride: boolean; isMasterDefault: boolean; isSelected: boolean; isRecommended: boolean;
}

export function resolveMergeFieldOptionState(
  field: ItemFieldDiff,
  opt: FieldOptionValue,
  activeOverrideValue: unknown,
): MergeFieldOptionState {
  const masterValue = field.masterValue?.rawValue;
  const isExplicitOverride =
    activeOverrideValue !== undefined &&
    activeOverrideValue !== null &&
    (opt.rawValue === activeOverrideValue ||
      (opt.isEmpty && (activeOverrideValue === '' || (Array.isArray(activeOverrideValue) && activeOverrideValue.length === 0))) ||
      normalizeCompareValue(opt.rawValue, field.key) === normalizeCompareValue(activeOverrideValue, field.key));
  const isMasterDefault = (activeOverrideValue === undefined || activeOverrideValue === null) && opt.isMaster && opt.rawValue === masterValue;
  const isSelected = isExplicitOverride || isMasterDefault;
  const isRecommended = field.hasConflict && opt.itemId === field.recommendedItemId && !isSelected;
  return { isExplicitOverride, isMasterDefault, isSelected, isRecommended };
}
