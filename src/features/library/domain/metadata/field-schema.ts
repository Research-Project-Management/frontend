import type {
  Item,
  PreparedInspectorFieldContext,
} from '@/features/library/types/core.types';
import { ALL_SCHEMA_FIELD_KEYS } from '@/features/library/domain/metadata/item-type-mappings';
import { normalizeCanonicalItemType, registerSchemaRegistryUpdateListener, type SchemaFieldDefinition } from '@/features/library/domain/metadata/item-type-registry';
import { cleanDoi } from '../identifiers';
import { isRecord, asRecord, getStringField, toSafeString } from '../type-guards';
import { isValidValue, cleanValue, parseItemExtraField, stripOrUpdateExtraKeyLine } from './mapper';
import { FIRST_CLASS_ITEM_COLUMNS, CANONICAL_FIELD_ALIASES, buildDerivedFieldMappings, getDirectExtraAliases, parseValidYear } from './extra-rules';
import {
  applyCoupledFieldSynchronization,
  type FieldLookupSource,
  type InspectorFieldDescriptor,
  INSPECTOR_FIELD_DESCRIPTORS,
} from './field-descriptors';
import { ALL_SCHEMA_PROMOTE_KEYS } from '@/features/library/domain/metadata/mapper';

/**
 * Single Source of Truth for Bibliographic Schema v42 Field Resolution, Alias Fallback Chains,
 * First-Class Column Mapping, and Atomic Inspector Patch Construction.
 */


export {
  ALL_SCHEMA_FIELD_KEYS,
  FIRST_CLASS_ITEM_COLUMNS,
  CANONICAL_FIELD_ALIASES,
  buildDerivedFieldMappings,
  getDirectExtraAliases,
  parseValidYear,
  applyCoupledFieldSynchronization,
  type FieldLookupSource,
  type InspectorFieldDescriptor,
  INSPECTOR_FIELD_DESCRIPTORS,
};

const DERIVED_FIELD_MAPPINGS = buildDerivedFieldMappings();

const FIELD_FALLBACK_CHAINS: Record<
  string,
  ReadonlyArray<readonly ["p" | "ef", string]>
> = DERIVED_FIELD_MAPPINGS.fallbackChains;

export const MULTI_KEY_SYNC_SETTERS: Record<string, readonly string[]> =
  DERIVED_FIELD_MAPPINGS.syncSetters;

const DIRECT_METADATA_FIELDS: Set<string> = new Set<string>([
  ...Array.from(ALL_SCHEMA_FIELD_KEYS).filter((k) => k !== "title" && k !== "extra"),
  ...Array.from(FIRST_CLASS_ITEM_COLUMNS).filter((k) => k !== "title" && k !== "itemType" && k !== "year"),
  ...Object.keys(CANONICAL_FIELD_ALIASES),
  "version",
  "chapter",
  "chapterNumber",
  "statuteNumber",
]);

function refreshDerivedFieldMappings(): void {
  const next = buildDerivedFieldMappings();
  for (const k of Object.keys(FIELD_FALLBACK_CHAINS)) delete FIELD_FALLBACK_CHAINS[k];
  Object.assign(FIELD_FALLBACK_CHAINS, next.fallbackChains);
  for (const k of Object.keys(MULTI_KEY_SYNC_SETTERS)) delete MULTI_KEY_SYNC_SETTERS[k];
  Object.assign(MULTI_KEY_SYNC_SETTERS, next.syncSetters);
  for (const k of ALL_SCHEMA_FIELD_KEYS) {
    if (k !== "title" && k !== "extra") DIRECT_METADATA_FIELDS.add(k);
  }
}

registerSchemaRegistryUpdateListener(refreshDerivedFieldMappings);

const SUBTYPE_FIELD_KEYS: ReadonlySet<string> = new Set([
  "reporttype",
  "thesistype",
  "manuscripttype",
  "websitetype",
  "lettertype",
  "maptype",
  "presentationtype",
  "posttype",
  "genre",
  "type",
]);

function pickFirst(
  p: Record<string, unknown>,
  ef: Record<string, unknown>,
  entries: ReadonlyArray<readonly ["p" | "ef", string]>,
  fieldKeyLower?: string,
): unknown {
  const isSubtypeField = Boolean(
    fieldKeyLower && SUBTYPE_FIELD_KEYS.has(fieldKeyLower),
  );
  const rawItemType =
    typeof p.itemType === "string" ? p.itemType.trim().toLowerCase() : "";
  const canonicalItemType = rawItemType
    ? normalizeCanonicalItemType(rawItemType).toLowerCase()
    : "";
  const rawConferenceName =
    fieldKeyLower === "proceedingstitle" && canonicalItemType === "conferencepaper"
      ? toSafeString(p.conferenceName || ef.conferenceName || "").trim().toLowerCase()
      : "";

  for (const [src, k] of entries) {
    const v = src === "p" ? p[k] : ef[k];
    if (!isValidValue(v)) continue;
    if (isSubtypeField && typeof v === "string") {
      const candidateLower = v.trim().toLowerCase();
      if (
        candidateLower &&
        (candidateLower === rawItemType || candidateLower === canonicalItemType)
      ) {
        continue;
      }
    }
    if (
      rawConferenceName &&
      k === "publicationTitle" &&
      typeof v === "string" &&
      v.trim().toLowerCase() === rawConferenceName &&
      !isValidValue(p.proceedingsTitle) &&
      !isValidValue(ef.proceedingsTitle)
    ) {
      continue;
    }
    return v;
  }
  return undefined;
}

export type { PreparedInspectorFieldContext };

const PREPARED_ITEM_CONTEXT_CACHE = new WeakMap<
  object,
  PreparedInspectorFieldContext
>();

/**
 * Pre-computes the merged `extra` + `extraFields` lookup dictionary and `displayDoi`
 * once per `Item` ($O(1)$ per field lookup instead of re-parsing `item.extra` $O(F)$ times).
 */
export function prepareInspectorFieldContext(
  item: Item | Partial<Item> | undefined,
  preParsedExtraMap?: Record<string, string>,
  preCleanedDoi?: string,
): PreparedInspectorFieldContext | null {
  if (!item) return null;
  const canUseWeakCache =
    typeof item === "object" && preParsedExtraMap === undefined && preCleanedDoi === undefined;
  if (canUseWeakCache) {
    const cached = PREPARED_ITEM_CONTEXT_CACHE.get(item);
    if (cached) return cached;
  }
  const p: Record<string, unknown> = isRecord(item) ? item : {};
  const parsedExtraMap = preParsedExtraMap ?? parseItemExtraField(item.extra);
  const rawEf = asRecord(item.extraFields) ?? {};
  const ef: Record<string, unknown> =
    Object.keys(parsedExtraMap).length > 0 ? { ...parsedExtraMap, ...rawEf } : { ...rawEf };

  for (const [k, v] of Object.entries(rawEf)) {
    if (v === null) {
      for (const alias of getDirectExtraAliases(k)) {
        ef[alias] = null;
        ef[alias.toLowerCase()] = null;
      }
    }
  }

  const isDoiCleared = item.doi === "" && (rawEf.doi === null || rawEf.DOI === null);
  const fallbackDoi = isDoiCleared
    ? ""
    : item.doi || getStringField(p, "DOI") || (typeof ef.doi === "string" ? ef.doi : undefined);
  const displayDoi = preCleanedDoi !== undefined ? preCleanedDoi : cleanDoi(fallbackDoi);
  const ctx: PreparedInspectorFieldContext = { p, ef, displayDoi };
  if (canUseWeakCache) {
    PREPARED_ITEM_CONTEXT_CACHE.set(item, ctx);
  }
  return ctx;
}

export const EXTRA_FIELD_FALLBACKS: Record<string, readonly string[]> = {
  publicationDate: [
    "date",
    "issueDate",
    "dateDecided",
    "dateEnacted",
    "filingDate",
  ],
  issue: [
    "number",
    "patentNumber",
    "reportNumber",
    "docketNumber",
    "publicLawNumber",
    "billNumber",
    "documentNumber",
    "identifier",
    "episodeNumber",
  ],
  place: ["eventPlace", "country", "repositoryLocation"],
  publisher: [
    "university",
    "institution",
    "issuingAuthority",
    "authority",
    "organization",
    "company",
    "repository",
    "court",
    "distributor",
    "studio",
    "network",
    "label",
  ],
  series: ["seriesTitle"],
  seriesTitle: ["series"],
};

/**
 * Pure helper to resolve the display value of any bibliographic schema field from an Item.
 */
export function resolveInspectorFieldValue(
  item: Item | Partial<Item> | undefined,
  fieldKey: string,
  precomputedContext?: PreparedInspectorFieldContext | null,
): string {
  if (!item) return "";
  const ctx = precomputedContext ?? prepareInspectorFieldContext(item);
  if (!ctx) return "";
  const { p, ef, displayDoi } = ctx;
  const keyLower = fieldKey.toLowerCase();

  const descriptor = INSPECTOR_FIELD_DESCRIPTORS[keyLower];
  if (descriptor?.get) {
    return descriptor.get({ p, ef, displayDoi, fieldKey });
  }

  const fallbackChain = FIELD_FALLBACK_CHAINS[keyLower];
  if (fallbackChain) {
    const resolved = cleanValue(pickFirst(p, ef, fallbackChain, keyLower));
    if (resolved) return resolved;
  }

  const directOrCustom = cleanValue(
    p[fieldKey] ??
      ef[fieldKey] ??
      ef[keyLower] ??
      asRecord(p.customFields)?.[fieldKey],
  );
  if (directOrCustom) return directOrCustom;

  const aliases = EXTRA_FIELD_FALLBACKS[fieldKey];
  if (aliases) {
    for (const alias of aliases) {
      const candidate = cleanValue(p[alias] ?? ef[alias]);
      if (candidate) return candidate;
    }
  }
  return "";
}

/**
 * Pure helper to construct an atomic update patch for an Item when a dynamic Inspector field is saved.
 * Synchronizes both top-level properties, coupled type-specific fields, and `extraFields`
 * so non-column bibliographic fields and existing `extraFields` entries stay 100% consistent.
 */
export function buildInspectorFieldPatch(
  itemOrType: Item | Partial<Item> | Record<string, unknown> | string,
  fieldDefOrKey: SchemaFieldDefinition | { field: string } | string,
  val: string,
  maybeItem?: Item | Partial<Item> | Record<string, unknown>,
): Partial<Item> & Record<string, unknown> {
  const item: Partial<Item> & Record<string, unknown> =
    typeof itemOrType === "string"
      ? { ...(maybeItem || {}), itemType: itemOrType }
      : { ...(itemOrType || {}) };
  const key =
    typeof fieldDefOrKey === "string" ? fieldDefOrKey : fieldDefOrKey.field;
  const keyLower = key.toLowerCase();
  const isClearing = !val.trim();
  const currentExtraFields = asRecord(item.extraFields) ?? {};

  let patch: Partial<Item> & Record<string, unknown> = {};
  const descriptor = INSPECTOR_FIELD_DESCRIPTORS[keyLower];
  const syncTargets = MULTI_KEY_SYNC_SETTERS[keyLower];

  if (descriptor?.patch) {
    patch = descriptor.patch(val, item, currentExtraFields);
  } else if (syncTargets) {
    const updatedEf: Record<string, unknown> = { ...currentExtraFields };
    let shouldSyncExtraFields = false;
    for (const targetKey of syncTargets) {
      if (
        keyLower === "conferencename" &&
        targetKey === "publicationTitle" &&
        item.itemType === "conferencePaper"
      ) {
        continue;
      }
      patch[targetKey] = val || "";
      if (
        isClearing ||
        SUBTYPE_FIELD_KEYS.has(keyLower) ||
        targetKey in currentExtraFields ||
        !FIRST_CLASS_ITEM_COLUMNS.has(targetKey)
      ) {
        updatedEf[targetKey] = val || null;
        shouldSyncExtraFields = true;
      }
    }
    if (shouldSyncExtraFields) {
      patch.extraFields = updatedEf;
    }
  } else {
    patch = { [key]: val || "" };
    const isSubtype = SUBTYPE_FIELD_KEYS.has(keyLower);
    if (isSubtype) {
      patch.type = val || "";
      patch.genre = val || "";
    }
    if (
      isClearing ||
      isSubtype ||
      key in currentExtraFields ||
      !FIRST_CLASS_ITEM_COLUMNS.has(key)
    ) {
      patch.extraFields = {
        ...currentExtraFields,
        [key]: val || null,
        ...(isSubtype ? { type: val || null, genre: val || null } : {}),
      };
    }
  }

  applyCoupledFieldSynchronization(item, key, val, patch);

  const directAliases = getDirectExtraAliases(key);
  if (directAliases.length > 0 || patch.extraFields) {
    const patchEf = asRecord(patch.extraFields) ?? {};
    const nextEf: Record<string, unknown> = {
      ...currentExtraFields,
      ...patchEf,
    };
    const collapsedKey = keyLower.replace(/[\s_-]+/g, "");
    const effectiveValForEf =
      keyLower === "doi"
        ? cleanDoi(val) || null
        : collapsedKey === "arxivid" ||
            collapsedKey === "archiveid" ||
            collapsedKey === "arxiv"
          ? val.replace(/\s*\[.*?\]\s*$/, "").trim().replace(/^arxiv:\s*/i, "") || null
          : val.trim() || null;

    let aliasMutated = Boolean(patch.extraFields);
    for (const alias of directAliases) {
      if (alias === "DOI" && effectiveValForEf !== null && keyLower === "doi") {
        nextEf.DOI = null;
      } else {
        nextEf[alias] = effectiveValForEf;
      }
      aliasMutated = true;
    }
    for (const existingKey of Object.keys(currentExtraFields)) {
      if (
        existingKey.toLowerCase().replace(/[\s_-]+/g, "") === collapsedKey &&
        !(existingKey in patchEf)
      ) {
        nextEf[existingKey] = effectiveValForEf;
        aliasMutated = true;
      }
    }
    if (aliasMutated) {
      patch.extraFields = nextEf;
    }
  }

  const collapsedKeyForExtra = keyLower.replace(/[\s_-]+/g, "");
  const effectiveExtraLineVal =
    keyLower === "doi"
      ? cleanDoi(val)
      : collapsedKeyForExtra === "arxivid" ||
          collapsedKeyForExtra === "archiveid" ||
          collapsedKeyForExtra === "arxiv"
        ? val.replace(/\s*\[.*?\]\s*$/, "").trim().replace(/^arxiv:\s*/i, "")
        : val.trim();
  const updatedExtraText = stripOrUpdateExtraKeyLine(
    item.extra,
    key,
    effectiveExtraLineVal,
  );
  if (updatedExtraText !== undefined) {
    patch.extra = updatedExtraText;
  }

  const currentMeta = asRecord(item.metadata);
  if (isClearing && currentMeta) {
    const clearedMetaTombstones: Record<string, unknown> = {};
    const keysToClear = new Set<string>([
      key,
      ...(syncTargets || []),
      ...directAliases,
      ...Object.keys(patch).filter((k) => k !== "extraFields" && k !== "metadata" && k !== "itemType" && k !== "extra"),
    ]);
    let metaMutated = false;
    for (const k of keysToClear) {
      if (k in currentMeta && currentMeta[k] !== null) {
        clearedMetaTombstones[k] = null;
        metaMutated = true;
      }
    }
    if (metaMutated) {
      patch.metadata = clearedMetaTombstones;
    }
  }

  if (item.itemType) {
    patch.itemType = item.itemType;
  }

  return patch;
}

export function cloneSnapshotValue(val: unknown): unknown {
  if (Array.isArray(val)) {
    return val.map((item: unknown) => (isRecord(item) ? { ...item } : item));
  }
  if (isRecord(val)) return { ...val };
  return val;
}

const TRANSIENT_PATCH_KEYS = new Set<string>(['version', 'silent', 'expectedVersion']);

const MULTI_KEY_SIBLING_FALLBACKS: Record<string, readonly string[]> = {
  abstract: ['abstractNote', 'abstract'],
  abstractNote: ['abstractNote', 'abstract'],
  date: ['publicationDate', 'date', 'issueDate', 'dateDecided', 'dateEnacted', 'filingDate'],
  publicationDate: ['publicationDate', 'date', 'issueDate', 'dateDecided', 'dateEnacted', 'filingDate'],
  issueDate: ['issueDate', 'publicationDate', 'date'],
  dateDecided: ['dateDecided', 'publicationDate', 'date'],
  dateEnacted: ['dateEnacted', 'publicationDate', 'date'],
  filingDate: ['filingDate', 'date', 'publicationDate'],
  journal: ['publicationTitle', 'journal'],
  publicationTitle: ['publicationTitle', 'journal'],
  journalAbbr: ['journalAbbreviation', 'journalAbbr'],
  journalAbbreviation: ['journalAbbreviation', 'journalAbbr'],
  accessedAt: ['accessDate', 'accessedAt'],
  accessDate: ['accessDate', 'accessedAt'],
  rights: ['license', 'rights'],
  license: ['license', 'rights'],
  numPages: ['numberOfPages', 'numPages'],
  numberOfPages: ['numberOfPages', 'numPages'],
  archiveID: ['arxivId', 'archiveID', 'archiveId'],
  archiveId: ['arxivId', 'archiveID', 'archiveId'],
  arxivId: ['arxivId', 'archiveID', 'archiveId'],
};

function resolvePreviousScalarValue(itemRecord: Record<string, unknown>, key: string): unknown {
  if (itemRecord[key] !== undefined) return itemRecord[key];
  const currentEf = asRecord(itemRecord.extraFields) ?? undefined;
  const siblingCandidates = MULTI_KEY_SIBLING_FALLBACKS[key] ?? CANONICAL_FIELD_ALIASES[key];
  if (siblingCandidates) {
    for (const sibling of siblingCandidates) {
      if (itemRecord[sibling] !== undefined) return itemRecord[sibling];
      if (currentEf && currentEf[sibling] !== undefined) return currentEf[sibling];
    }
  }
  return currentEf && currentEf[key] !== undefined ? currentEf[key] : undefined;
}

export function buildInverseMetadataPatch(currentItem: Item, forwardPatch: Partial<Item>): Partial<Item> {
  const itemRecord: Record<string, unknown> = currentItem;
  const patchRecord: Record<string, unknown> = forwardPatch;
  const inverse: Partial<Item> & Record<string, unknown> = {};

  for (const key of Object.keys(patchRecord)) {
    if (TRANSIENT_PATCH_KEYS.has(key)) continue;
    if (key === 'extraFields' || key === 'metadata') {
      const forwardNested = asRecord(patchRecord[key]);
      if (forwardNested) {
        const currentNested = asRecord(itemRecord[key]) ?? {};
        const inverseNested: Record<string, unknown> = { ...currentNested };
        for (const subKey of Object.keys(forwardNested)) {
          inverseNested[subKey] =
            subKey in currentNested && currentNested[subKey] !== undefined ? cloneSnapshotValue(currentNested[subKey]) : null;
        }
        inverse[key] = inverseNested;
      }
      continue;
    }
    const prevVal = resolvePreviousScalarValue(itemRecord, key);
    inverse[key] = prevVal === undefined ? null : cloneSnapshotValue(prevVal);
  }
  return inverse;
}

const BASE_PRE_CONVERSION_SCALAR_KEYS = [
  'title', 'isbn', 'issn', 'doi', 'pmid', 'pmcid', 'arxivId', 'volume', 'issue', 'pages',
  'numberOfPages', 'edition', 'series', 'seriesTitle', 'seriesNumber', 'place', 'abstract',
  'abstractNote', 'url', 'openAccessPdfUrl', 'language', 'rights', 'license', 'archive',
  'archiveLocation', 'callNumber', 'shortTitle', 'year', 'publicationDate', 'date', 'accessDate',
  'journalAbbreviation', 'citationKey', 'itemType', 'extra', 'publicationTitle', 'venue', 'publisher',
] as const;

export const PRE_CONVERSION_BIBLIOGRAPHIC_SCALAR_KEYS: readonly string[] = Array.from(
  new Set<string>([...BASE_PRE_CONVERSION_SCALAR_KEYS, ...ALL_SCHEMA_PROMOTE_KEYS]),
);

export function buildPreConversionSnapshot(sourceItem: Partial<Item>): Partial<Item> {
  const srcRecord: Record<string, unknown> = sourceItem;
  const snap: Partial<Item> & Record<string, unknown> = {};
  if (typeof sourceItem.id === 'string' && sourceItem.id) snap.id = sourceItem.id;

  const allKeysToSnapshot = new Set<string>([...PRE_CONVERSION_BIBLIOGRAPHIC_SCALAR_KEYS, ...ALL_SCHEMA_PROMOTE_KEYS]);
  for (const key of allKeysToSnapshot) {
    if (srcRecord[key] !== undefined) {
      const orig = srcRecord[key];
      snap[key] =
        typeof orig === 'string' || typeof orig === 'number' || typeof orig === 'boolean'
          ? orig
          : cloneSnapshotValue(orig);
    }
  }
  snap.extra = typeof sourceItem.extra === 'string' ? sourceItem.extra : '';
  const srcEf = asRecord(sourceItem.extraFields);
  if (srcEf) {
    snap.extraFields = { ...srcEf };
  }
  if (Array.isArray(sourceItem.creators)) snap.creators = sourceItem.creators.map((c) => ({ ...c }));
  if (Array.isArray(sourceItem.contributors)) snap.contributors = sourceItem.contributors.map((c) => ({ ...c }));
  if (Array.isArray(sourceItem.authors)) snap.authors = [...sourceItem.authors];
  return snap;
}
