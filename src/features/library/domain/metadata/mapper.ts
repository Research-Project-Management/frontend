import type { Item } from '@/features/library/types/core.types';
import { ALL_SCHEMA_FIELD_KEYS } from '@/features/library/domain/metadata/item-type-mappings';
import { normalizeCanonicalItemType, registerSchemaRegistryUpdateListener } from '@/features/library/domain/metadata/item-type-registry';
import { normalizeAuthors } from '../creators';
import { isRecord, asRecord, getStringField, getBooleanField, toSafeString, toStringArray } from '../type-guards';
import { isValidValue, stripLatexMarkup, cleanFilenameToTitle } from './sanitizers';
import { getItemDisplayTitle, getItemDisplayDate } from './extra';

export * from './sanitizers';
export * from './extra';

const MUTABLE_SCHEMA_PROMOTE_KEYS: string[] = Array.from(ALL_SCHEMA_FIELD_KEYS).filter((k) => k !== 'title' && k !== 'extra');
export const ALL_SCHEMA_PROMOTE_KEYS: readonly string[] = MUTABLE_SCHEMA_PROMOTE_KEYS;
const ALL_SCHEMA_PROMOTE_KEY_SET = new Set<string>(MUTABLE_SCHEMA_PROMOTE_KEYS);

function refreshSchemaPromoteKeys(): void {
  const nextKeys = Array.from(ALL_SCHEMA_FIELD_KEYS).filter((k) => k !== 'title' && k !== 'extra');
  MUTABLE_SCHEMA_PROMOTE_KEYS.splice(0, MUTABLE_SCHEMA_PROMOTE_KEYS.length, ...nextKeys);
  ALL_SCHEMA_PROMOTE_KEY_SET.clear();
  for (const k of nextKeys) ALL_SCHEMA_PROMOTE_KEY_SET.add(k);
}
registerSchemaRegistryUpdateListener(refreshSchemaPromoteKeys);

const CONTAINER_TITLE_CANDIDATE_KEYS = [
  'publicationTitle', 'containerTitle', 'journal', 'bookTitle', 'proceedingsTitle', 'encyclopediaTitle',
  'dictionaryTitle', 'websiteTitle', 'blogTitle', 'forumTitle', 'programTitle', 'seriesTitle', 'sessionTitle', 'meetingName',
] as const;

const SUBTYPE_CANDIDATE_KEYS = [
  'type', 'genre', 'thesisType', 'reportType', 'presentationType', 'manuscriptType', 'websiteType', 'postType', 'letterType', 'mapType',
] as const;

const PLACE_CANDIDATE_KEYS = ['eventPlace', 'address', 'location', 'repositoryLocation', 'country'] as const;

const PUBLISHER_CANDIDATE_KEYS = [
  'publisher', 'university', 'institution', 'issuingAuthority', 'authority', 'court', 'legislativeBody',
  'company', 'organization', 'repository', 'distributor', 'studio', 'network', 'label',
] as const;

const DATE_CANDIDATE_KEYS = ['publicationDate', 'date', 'issueDate', 'dateDecided', 'dateEnacted'] as const;

const CANONICAL_SCALAR_PROJECTIONS: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['abstractNote', ['abstractNote', 'abstract']], ['publicationTitle', ['publicationTitle', 'journal']],
  ['journalAbbreviation', ['journalAbbreviation', 'journalAbbr']], ['doi', ['doi', 'DOI']],
  ['issn', ['issn', 'ISSN']], ['isbn', ['isbn', 'ISBN']], ['pmid', ['pmid', 'PMID']],
  ['pmcid', ['pmcid', 'PMCID']], ['arxivId', ['arxivId', 'archiveID', 'archiveId']],
  ['license', ['license', 'rights']], ['accessDate', ['accessDate', 'accessedAt']],
  ['citationKey', ['citationKey', 'key']], ['retractionReason', ['retractionReason', 'reason']],
  ['itemType', ['itemType', 'type']], ['volume', ['volume', 'reporterVolume', 'codeNumber', 'codeVolume']],
  ['pages', ['pages', 'firstPage', 'codePages']],
];

const EMPTY_BACKEND_ITEM_DEFAULTS: Item = {
  id: '', title: 'Untitled', itemType: 'journalArticle', authors: [], editors: [], creators: [], contributors: [],
  year: 0, publicationTitle: '', journalAbbreviation: '', publisher: '', volume: '', issue: '', pages: '',
  isbn: '', issn: '', doi: '', url: '', abstractNote: '', keywords: [], language: '', shortTitle: '',
  license: '', citationKey: '', extra: '', extraFields: {}, fields: {}, tags: [], itemTags: [],
  collections: [], collectionIds: [], attachments: [], notes: [], fileUrl: '', filename: '', mimeType: '',
  size: 0, hasFile: false, fileCount: 0, notesCount: 0, noteCount: 0, attachmentCount: 0, isStarred: false,
  isRead: false, readStatus: 'unread', rating: 0, isRetracted: false, isMyPublication: false,
  crossrefEnriched: false, identifiers: [], version: 1, isDeleted: false,
  createdAt: '1970-01-01T00:00:00.000Z', updatedAt: '1970-01-01T00:00:00.000Z',
};

function pickFirstValidField(rec: Record<string, unknown>, ef: Record<string, unknown>, keys: readonly string[]): unknown {
  for (const k of keys) if (isValidValue(rec[k])) return rec[k];
  for (const k of keys) {
    if (k in rec && (rec[k] === '' || rec[k] === null)) continue;
    if (ef[k] !== null && isValidValue(ef[k])) return ef[k];
  }
  return undefined;
}

const RELATIONAL_IDENTIFIER_KEY_MAP: Readonly<Record<string, string>> = {
  doi: 'doi', arxiv: 'arxivId', arxivid: 'arxivId', archiveid: 'arxivId', pmid: 'pmid', pmcid: 'pmcid', isbn: 'isbn', issn: 'issn',
};

const IDENTIFIER_UPPER_ALIAS_MAP: Readonly<Record<string, readonly string[]>> = {
  doi: ['DOI'], arxivId: ['archiveID', 'archiveId'], pmid: ['PMID'], pmcid: ['PMCID'], isbn: ['ISBN'], issn: ['ISSN'],
};

function hydrateIdentifiersFromRelationalArray(rec: Record<string, unknown>, ef: Record<string, unknown>): void {
  const identifiers = Array.isArray(rec.identifiers) ? rec.identifiers : [];
  for (const rawIdent of identifiers) {
    if (!isRecord(rawIdent)) continue;
    const rawType = typeof rawIdent.type === 'string' ? rawIdent.type : typeof rawIdent.identifierType === 'string' ? rawIdent.identifierType : '';
    const targetKey = RELATIONAL_IDENTIFIER_KEY_MAP[rawType.trim().toLowerCase().replace(/[\s_-]+/g, '')];
    if (!targetKey) continue;
    const rawValue = typeof rawIdent.value === 'string' ? rawIdent.value.trim() : '';
    if (!isValidValue(rawValue)) continue;

    const aliases = IDENTIFIER_UPPER_ALIAS_MAP[targetKey] ?? [];
    const isTombstoned =
      (targetKey in rec && (rec[targetKey] === null || rec[targetKey] === '')) ||
      (targetKey in ef && (ef[targetKey] === null || ef[targetKey] === '')) ||
      aliases.some((alias) => (alias in rec && (rec[alias] === null || rec[alias] === '')) || (alias in ef && (ef[alias] === null || ef[alias] === '')));
    if (isTombstoned) continue;

    if (isValidValue(rec[targetKey]) || isValidValue(ef[targetKey]) || aliases.some((alias) => isValidValue(rec[alias]) || isValidValue(ef[alias]))) {
      continue;
    }
    ef[targetKey] = rawValue;
    rec[targetKey] = rawValue;
  }
}

function mergeRawItemPartials(rec: Record<string, unknown>): {
  mapped: Record<string, unknown>;
  ef: Record<string, unknown>;
} {
  const rawMetadata = asRecord(rec.metadata) ?? {};
  const rawExtraFields = asRecord(rec.extraFields) ?? {};

  const clearedOrTombstonedKeys = new Set<string>();
  for (const k of Object.keys(rec)) {
    if (rec[k] === '' || rec[k] === null) clearedOrTombstonedKeys.add(k);
  }
  if (Array.isArray(rec.tags) || Array.isArray(rec.itemTags)) {
    clearedOrTombstonedKeys.add('tags');
    clearedOrTombstonedKeys.add('keywords');
    clearedOrTombstonedKeys.add('labels');
    clearedOrTombstonedKeys.add('typedTags');
    clearedOrTombstonedKeys.add('keywordsList');
  }
  for (const k of Object.keys(rawExtraFields)) {
    if (rawExtraFields[k] === null) clearedOrTombstonedKeys.add(k);
  }

  const filteredMetadata: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rawMetadata)) {
    if (!clearedOrTombstonedKeys.has(k)) filteredMetadata[k] = v;
  }

  const ef: Record<string, unknown> = { ...filteredMetadata, ...rawExtraFields };
  const mapped: Record<string, unknown> = { ...filteredMetadata, ...rec };

  const unmappedFieldsLower = new Set<string>();
  for (const k of Object.keys(ef)) {
    const m = k.match(/^__unmapped_[^_]+_(.+)$/i);
    if (m?.[1]) unmappedFieldsLower.add(m[1].toLowerCase().replace(/[\s_-]+/g, ''));
  }

  const efKeys = Object.keys(ef);
  if (efKeys.length > 0) {
    mapped.extraFields = { ...ef };
    for (const k of efKeys) {
      const normKey = k.toLowerCase().replace(/[\s_-]+/g, '');
      if (unmappedFieldsLower.has(normKey) || clearedOrTombstonedKeys.has(k)) continue;
      if (ALL_SCHEMA_PROMOTE_KEY_SET.has(k) && !isValidValue(mapped[k]) && isValidValue(ef[k])) {
        mapped[k] = ef[k];
      }
    }
  }

  return { mapped, ef };
}

export function hasExplicitUserStateInPayload(
  raw?: Partial<Item> | Record<string, unknown> | null,
): boolean {
  const rawVal: unknown = raw;
  if (!isRecord(rawVal)) return false;
  const explicitFlag = getBooleanField(rawVal, '_hasExplicitUserState');
  if (explicitFlag !== undefined) {
    return explicitFlag;
  }
  return (
    Array.isArray(rawVal.states) ||
    Array.isArray(rawVal.userStates) ||
    rawVal.isStarred !== undefined ||
    rawVal.isRead !== undefined ||
    rawVal.readStatus !== undefined ||
    rawVal.rating !== undefined ||
    rawVal.currentPage !== undefined ||
    rawVal.lastReadPage !== undefined ||
    rawVal.scrollPosition !== undefined ||
    rawVal.lastOpenedAt !== undefined
  );
}

export function getAssignedCollectionIds(item: Partial<Item> | null | undefined): string[] {
  if (!item) return [];
  const ids = new Set<string>();
  if (Array.isArray(item.collectionIds)) {
    for (const id of item.collectionIds) {
      if (typeof id === 'string' && id.trim()) ids.add(id.trim());
    }
  }
  if (Array.isArray(item.collections)) {
    for (const c of item.collections) {
      if (isRecord(c)) {
        const cid = getStringField(c, 'collectionId') || getStringField(c, 'id');
        if (cid && cid.trim()) ids.add(cid.trim());
      }
    }
  }
  return Array.from(ids);
}

interface ProvisionalUploadItemInput {
  id: string; filename?: string; fileName?: string; extractedTitle?: string;
  fileSize?: number; mimeType?: string; fileUrl?: string;
  status: 'uploading' | 'extracting' | 'completed' | 'error' | 'UPLOADING' | 'PROCESSING' | 'SUCCEEDED' | 'FAILED';
  progress: number; error?: string; createdAt: string;
}

export function createProvisionalUploadItem(
  p: ProvisionalUploadItemInput,
  spaceId?: string,
  collectionId?: string | null,
): Item {
  const rawName = p.filename ?? p.fileName ?? '';
  const title = p.extractedTitle || cleanFilenameToTitle(rawName);
  const isExtracting = p.status === 'extracting' || p.status === 'PROCESSING';
  return {
    ...EMPTY_BACKEND_ITEM_DEFAULTS,
    id: p.id, title, itemType: 'journalArticle',
    authors: isExtracting ? ['Processing metadata...'] : ['Uploading raw file...'],
    year: null, spaceId: spaceId ?? null,
    collectionIds: collectionId ? [collectionId] : [],
    attachments: [{
      id: `att-${p.id}`, filename: rawName, size: p.fileSize ?? 0,
      mimeType: p.mimeType || 'application/pdf', url: p.fileUrl || '',
      linkMode: 'imported_file', attachmentType: 'supplementary',
    }],
    hasFile: true, fileCount: 1, attachmentCount: 1,
    createdAt: p.createdAt, dateAdded: p.createdAt,
    _isProcessing: true, _processingStatus: p.status,
    _processingProgress: p.progress, _processingError: p.error,
  };
}

const CONTAINER_VENUE_FIELD_BY_TYPE: Readonly<Record<string, string>> = {
  conferencePaper: 'proceedingsTitle', bookSection: 'bookTitle', webpage: 'websiteTitle',
  blogPost: 'blogTitle', forumPost: 'forumTitle', dictionaryEntry: 'dictionaryTitle',
  encyclopediaArticle: 'encyclopediaTitle', presentation: 'sessionTitle', case: 'reporter',
  statute: 'code', tvBroadcast: 'programTitle', radioBroadcast: 'programTitle',
  podcast: 'seriesTitle', audioRecording: 'seriesTitle',
};

function projectContainerAndVenueTitles(
  mapped: Record<string, unknown>,
  rec: Record<string, unknown>,
  ef: Record<string, unknown>,
): void {
  if (!isValidValue(mapped.publicationTitle)) {
    const isPubTitleTombstoned =
      ('publicationTitle' in rec && (rec.publicationTitle === '' || rec.publicationTitle === null)) ||
      ef.publicationTitle === null;
    if (!isPubTitleTombstoned) {
      const containerTitle = pickFirstValidField(rec, ef, CONTAINER_TITLE_CANDIDATE_KEYS);
      if (isValidValue(containerTitle)) {
        mapped.publicationTitle = stripLatexMarkup(String(containerTitle).trim());
      }
    }
  }

  const rawItemType =
    typeof mapped.itemType === 'string'
      ? mapped.itemType.trim()
      : typeof rec.itemType === 'string'
        ? rec.itemType.trim()
        : '';
  const canonicalType = rawItemType ? normalizeCanonicalItemType(rawItemType) : '';
  const targetVenueField = CONTAINER_VENUE_FIELD_BY_TYPE[canonicalType] || CONTAINER_VENUE_FIELD_BY_TYPE[rawItemType];
  if (!targetVenueField) return;

  const isTargetTombstoned =
    (targetVenueField in rec && (rec[targetVenueField] === '' || rec[targetVenueField] === null)) ||
    ef[targetVenueField] === null;
  if (isTargetTombstoned) return;

  if (!isValidValue(mapped[targetVenueField])) {
    const pubTitle = pickFirstValidField(rec, ef, [
      targetVenueField,
      'publicationTitle',
      'containerTitle',
      'journal',
    ]);
    const effectiveVal = isValidValue(pubTitle) ? pubTitle : mapped.publicationTitle;
    if (isValidValue(effectiveVal)) {
      const cleanVal = stripLatexMarkup(toSafeString(effectiveVal).trim());
      mapped[targetVenueField] = cleanVal;
      ef[targetVenueField] = cleanVal;
      const currentEfObj = asRecord(mapped.extraFields) ?? {};
      mapped.extraFields = { ...currentEfObj, [targetVenueField]: cleanVal };
    }
  }
}

function projectCanonicalBaseFields(
  mapped: Record<string, unknown>,
  rec: Record<string, unknown>,
  ef: Record<string, unknown>,
): void {
  mapped.title = getItemDisplayTitle(mapped) || (typeof rec.title === 'string' ? rec.title : '');

  const hasExplicitEmptyCreators =
    (Array.isArray(rec.creators) &&
      rec.creators.length === 0 &&
      (!Array.isArray(rec.authors) || rec.authors.length === 0) &&
      (!Array.isArray(rec.contributors) || rec.contributors.length === 0 || ef.creators === null)) ||
    ef.creators === null;

  const toCreatorLikes = (val: unknown): Array<Record<string, unknown>> | undefined => {
    if (!Array.isArray(val)) return undefined;
    return val.filter(isRecord);
  };

  const normalizedAuthors = hasExplicitEmptyCreators
    ? []
    : normalizeAuthors(
        rec.authors,
        toCreatorLikes(Array.isArray(rec.creators) && rec.creators.length > 0 ? rec.creators : ef.creators),
        Array.isArray(rec.creators) && rec.creators.length === 0 && Array.isArray(rec.authors) && rec.authors.length === 0
          ? undefined
          : toCreatorLikes(rec.contributors),
      );
  if (hasExplicitEmptyCreators) {
    mapped.authors = [];
    mapped.creators = [];
    mapped.contributors = [];
  } else if (normalizedAuthors.length > 0 && (!Array.isArray(rec.authors) || rec.authors.length === 0)) {
    mapped.authors = normalizedAuthors;
  }

  const rawCreators: unknown = hasExplicitEmptyCreators
    ? []
    : Array.isArray(rec.creators) && rec.creators.length > 0
      ? rec.creators
      : ef.creators || rec.contributors;
  if (Array.isArray(rawCreators)) {
    mapped.creators = rawCreators.map((c: unknown, idx) => {
      if (!isRecord(c)) return c;
      const cr = c;
      const nested = asRecord(cr.contributor);
      const firstName =
        typeof cr.firstName === 'string' ? cr.firstName :
        typeof nested?.firstName === 'string' ? nested.firstName :
        typeof cr.given === 'string' ? cr.given :
        typeof nested?.given === 'string' ? nested.given : undefined;
      const lastName =
        typeof cr.lastName === 'string' ? cr.lastName :
        typeof nested?.lastName === 'string' ? nested.lastName :
        typeof cr.family === 'string' ? cr.family :
        typeof nested?.family === 'string' ? nested.family : undefined;
      const fullName =
        typeof cr.fullName === 'string' && cr.fullName.trim() ? cr.fullName.trim() :
        typeof nested?.fullName === 'string' && nested.fullName.trim() ? nested.fullName.trim() :
        typeof cr.name === 'string' && cr.name.trim() ? cr.name.trim() :
        typeof nested?.name === 'string' && nested.name.trim() ? nested.name.trim() :
        [firstName, lastName].filter(Boolean).join(' ').trim();
      return {
        ...cr,
        ...(firstName !== undefined ? { firstName } : {}),
        ...(lastName !== undefined ? { lastName } : {}),
        orderIndex: typeof cr.orderIndex === 'number' ? cr.orderIndex : idx,
        creatorType:
          typeof cr.creatorType === 'string' && cr.creatorType.trim() ? cr.creatorType.trim() :
          typeof cr.role === 'string' && cr.role.trim() ? cr.role.trim().toLowerCase() : 'author',
        fullName,
      };
    });
  }

  for (const [targetKey, sourceKeys] of CANONICAL_SCALAR_PROJECTIONS) {
    if (!isValidValue(mapped[targetKey])) {
      const val = pickFirstValidField(rec, ef, sourceKeys);
      if (isValidValue(val)) mapped[targetKey] = toSafeString(val).trim();
    }
  }

  const resolvedItemTypeLower = typeof mapped.itemType === 'string' ? mapped.itemType.trim().toLowerCase() : '';
  const canonicalItemTypeLower = resolvedItemTypeLower ? normalizeCanonicalItemType(resolvedItemTypeLower).toLowerCase() : '';
  const subtypeCandidates = [
    ef.type,
    rec.type,
    ...SUBTYPE_CANDIDATE_KEYS.filter((k) => k !== 'type').flatMap((k) => [rec[k], ef[k]]),
  ];
  let resolvedSubtype: string | undefined;
  for (const candidate of subtypeCandidates) {
    if (typeof candidate === 'string' && isValidValue(candidate)) {
      const trimmed = candidate.trim();
      const lower = trimmed.toLowerCase();
      if (lower && lower !== resolvedItemTypeLower && lower !== canonicalItemTypeLower) {
        resolvedSubtype = trimmed;
        break;
      }
    }
  }
  if (resolvedSubtype) {
    mapped.type = resolvedSubtype;
    const efRecord = asRecord(mapped.extraFields);
    if (efRecord) {
      efRecord.type = resolvedSubtype;
    }
  } else if (
    typeof mapped.type === 'string' &&
    (mapped.type.trim().toLowerCase() === resolvedItemTypeLower || mapped.type.trim().toLowerCase() === canonicalItemTypeLower)
  ) {
    delete mapped.type;
  }

  if (!isValidValue(mapped.numberOfPages)) {
    const numPagesVal = pickFirstValidField(rec, ef, ['numberOfPages', 'numPages']);
    if (isValidValue(numPagesVal)) mapped.numberOfPages = numPagesVal;
  }

  if ((!Array.isArray(mapped.notes) || mapped.notes.length === 0) && Array.isArray(rec.notesList) && rec.notesList.length > 0) {
    mapped.notes = rec.notesList;
  }
  if ((!Array.isArray(mapped.attachments) || mapped.attachments.length === 0) && Array.isArray(rec.files) && rec.files.length > 0) {
    mapped.attachments = rec.files;
  }

  const hasAuthoritativeTags = Array.isArray(rec.tags) || Array.isArray(rec.itemTags);
  const rawTagCandidates: unknown[] = hasAuthoritativeTags
    ? [
        ...(Array.isArray(rec.itemTags) ? rec.itemTags : []),
        ...(Array.isArray(rec.tags) ? rec.tags : []),
      ]
    : [
        ...(Array.isArray(ef.tags) ? ef.tags : []),
        ...(Array.isArray(ef.keywords) ? ef.keywords : []),
      ];

  if (hasAuthoritativeTags || rawTagCandidates.length > 0) {
    const seenTags = new Set<string>();
    const cleanTags: string[] = [];
    const structuredItemTags: Array<{
      id?: string;
      tagId?: string;
      name: string;
      type: 'manual' | 'automatic';
      color?: string;
      shortcut?: number | null;
      tag?: {
        id?: string;
        name: string;
        type: 'manual' | 'automatic';
        color?: string;
        shortcut?: number | null;
      };
    }> = [];

    for (const entry of rawTagCandidates) {
      let tagName = '';
      let tagType: 'manual' | 'automatic' = 'manual';
      let tagColor: string | undefined;
      let tagShortcut: number | null | undefined;
      let tagId: string | undefined;
      let itemTagId: string | undefined;

      if (typeof entry === 'string') {
        tagName = entry.trim();
      } else if (isRecord(entry)) {
        if (typeof entry.id === 'string') itemTagId = entry.id;
        if (typeof entry.tagId === 'string') tagId = entry.tagId;
        const innerTag = asRecord(entry.tag);
        if (typeof entry.name === 'string') tagName = entry.name.trim();
        else if (typeof entry.tag === 'string') tagName = entry.tag.trim();
        else if (innerTag && typeof innerTag.name === 'string') tagName = innerTag.name.trim();

        const rawType = entry.type ?? innerTag?.type;
        if (rawType === 'automatic' || rawType === 1 || rawType === '1') {
          tagType = 'automatic';
        }
        const rawColor = entry.color ?? innerTag?.color;
        if (typeof rawColor === 'string' && rawColor.trim()) tagColor = rawColor.trim();
        const rawShortcut = entry.shortcut ?? innerTag?.shortcut;
        if (typeof rawShortcut === 'number') tagShortcut = rawShortcut;
        if (!tagId && innerTag && typeof innerTag.id === 'string') tagId = innerTag.id;
      }

      if (tagName) {
        const lower = tagName.toLowerCase();
        if (!seenTags.has(lower)) {
          seenTags.add(lower);
          cleanTags.push(tagName);
          const resolvedTagId = tagId || itemTagId;
          structuredItemTags.push({
            ...(itemTagId ? { id: itemTagId } : {}),
            ...(resolvedTagId ? { tagId: resolvedTagId } : {}),
            name: tagName,
            type: tagType,
            ...(tagColor ? { color: tagColor } : {}),
            ...(tagShortcut !== undefined ? { shortcut: tagShortcut } : {}),
            tag: {
              ...(resolvedTagId ? { id: resolvedTagId } : {}),
              name: tagName,
              type: tagType,
              ...(tagColor ? { color: tagColor } : {}),
              ...(tagShortcut !== undefined ? { shortcut: tagShortcut } : {}),
            },
          });
        }
      }
    }
    mapped.tags = cleanTags;
    mapped.labels = cleanTags;
    mapped.keywords = cleanTags;
    mapped.itemTags = structuredItemTags;
    const nextEf = asRecord(mapped.extraFields);
    if (nextEf) {
      nextEf.tags = cleanTags;
      nextEf.labels = cleanTags;
      nextEf.keywords = cleanTags;
    }
  }

  if (!Array.isArray(mapped.collectionIds) || mapped.collectionIds.length === 0) {
    const derivedCollectionIds = new Set<string>();
    if (typeof rec.collectionId === 'string' && rec.collectionId.trim()) derivedCollectionIds.add(rec.collectionId.trim());
    const rawCols: unknown[] = Array.isArray(mapped.collections) ? mapped.collections : Array.isArray(rec.collections) ? rec.collections : [];
    for (const c of rawCols) {
      if (isRecord(c)) {
        const cid = c.collectionId ?? c.id;
        if (typeof cid === 'string' && cid.trim()) derivedCollectionIds.add(cid.trim());
      }
    }
    if (Array.isArray(rec.collectionItems)) {
      for (const ci of rec.collectionItems) {
        if (isRecord(ci)) {
          const innerCol = asRecord(ci.collection);
          const cid = ci.collectionId ?? innerCol?.id;
          if (typeof cid === 'string' && cid.trim()) derivedCollectionIds.add(cid.trim());
        }
      }
    }
    if (derivedCollectionIds.size > 0) mapped.collectionIds = Array.from(derivedCollectionIds);
  }

  const retractionDetails = asRecord(rec.retractionDetails) ?? asRecord(ef.retractionDetails) ?? undefined;
  const resolvedNoticeUrl =
    getStringField(retractionDetails, 'noticeUrl') ||
    getStringField(rec, 'noticeUrl') ||
    getStringField(ef, 'noticeUrl');
  if (resolvedNoticeUrl && resolvedNoticeUrl.trim()) mapped.noticeUrl = resolvedNoticeUrl.trim();
  if (mapped.notesCount === undefined && typeof rec.noteCount === 'number') mapped.notesCount = rec.noteCount;

  const resolvedIsMyPublication =
    rec.isMyPublication === true || rec.isInMyPublications === true || rec.inPublications === true ||
    ef.isMyPublication === true || ef.isInMyPublications === true || ef.inPublications === true ||
    mapped.isMyPublication === true || mapped.isInMyPublications === true || mapped.inPublications === true;
  mapped.isMyPublication = resolvedIsMyPublication;
  mapped.isInMyPublications = resolvedIsMyPublication;

  projectContainerAndVenueTitles(mapped, rec, ef);

  if (!isValidValue(rec.publisher)) {
    const rawPublisher = pickFirstValidField(rec, ef, PUBLISHER_CANDIDATE_KEYS);
    if (isValidValue(rawPublisher)) mapped.publisher = stripLatexMarkup(toSafeString(rawPublisher).trim());
  }

  if (!isValidValue(rec.year)) {
    const displayDate = getItemDisplayDate(mapped);
    const resolvedYear = typeof displayDate === 'number' ? displayDate : typeof rec.year === 'number' && rec.year > 0 ? rec.year : undefined;
    if (resolvedYear !== undefined) mapped.year = resolvedYear;
  }

  if (!isValidValue(rec.publicationDate) || !isValidValue(rec.date)) {
    const rawDateStr = pickFirstValidField(rec, ef, DATE_CANDIDATE_KEYS);
    if (isValidValue(rawDateStr)) {
      const cleanDate = toSafeString(rawDateStr).trim();
      if (!isValidValue(rec.publicationDate)) mapped.publicationDate = cleanDate;
      if (!isValidValue(rec.date)) mapped.date = cleanDate;
    }
  }

  const rawTypeForPlace =
    typeof mapped.itemType === 'string'
      ? mapped.itemType.trim()
      : typeof rec.itemType === 'string'
        ? rec.itemType.trim()
        : '';
  const canonicalPlaceType = rawTypeForPlace ? normalizeCanonicalItemType(rawTypeForPlace) : '';
  const isPlaceTombstoned =
    ('place' in rec && (rec.place === '' || rec.place === null)) ||
    ef.place === null;
  if (!isPlaceTombstoned && !isValidValue(rec.place) && !isValidValue(ef.place)) {
    const candidatePlaceKeys = PLACE_CANDIDATE_KEYS.filter(
      (k) =>
        !(k === 'eventPlace' && canonicalPlaceType === 'conferencePaper') &&
        !(k === 'country' && canonicalPlaceType === 'patent'),
    );
    const fallbackPlace = pickFirstValidField(rec, ef, candidatePlaceKeys);
    if (isValidValue(fallbackPlace)) mapped.place = toSafeString(fallbackPlace).trim();
  }
}

export function mapBackendItem(
  raw?: Partial<Item> | Record<string, unknown> | null,
): Item {
  if (!isRecord(raw)) return { ...EMPTY_BACKEND_ITEM_DEFAULTS };

  const rec: Record<string, unknown> = { ...raw };
  const hasExplicitUserState = hasExplicitUserStateInPayload(rec);
  const rawStates = Array.isArray(rec.states) ? rec.states : Array.isArray(rec.userStates) ? rec.userStates : undefined;
  const firstState = rawStates && rawStates.length > 0 ? asRecord(rawStates[0]) ?? undefined : undefined;

  const { mapped, ef } = mergeRawItemPartials(rec);
  hydrateIdentifiersFromRelationalArray(rec, ef);
  if (Object.keys(ef).length > 0) {
    mapped.extraFields = {
      ...(asRecord(mapped.extraFields) ?? {}),
      ...ef,
    };
  }
  const rawReadingState = asRecord(rec.readingState) ?? asRecord(rec.state) ?? undefined;
  const stateSource = firstState ?? rawReadingState;
  if (stateSource) {
    if (mapped.isStarred === undefined && typeof stateSource.isStarred === 'boolean') mapped.isStarred = stateSource.isStarred;
    if (mapped.readStatus === undefined && typeof stateSource.readStatus === 'string') {
      mapped.readStatus = stateSource.readStatus;
      mapped.isRead = stateSource.readStatus === 'completed';
    }
    if (mapped.rating === undefined && typeof stateSource.rating === 'number') mapped.rating = stateSource.rating;
    if (mapped.lastReadAt === undefined && stateSource.lastReadAt !== undefined) mapped.lastReadAt = stateSource.lastReadAt;
  }
  const resolvedCurrentPage =
    typeof rec.currentPage === 'number' ? rec.currentPage :
    typeof stateSource?.currentPage === 'number' ? stateSource.currentPage :
    typeof rec.lastReadPage === 'number' ? rec.lastReadPage :
    typeof stateSource?.lastReadPage === 'number' ? stateSource.lastReadPage : undefined;
  if (resolvedCurrentPage !== undefined) {
    if (mapped.currentPage === undefined) mapped.currentPage = resolvedCurrentPage;
    if (mapped.lastReadPage === undefined) mapped.lastReadPage = resolvedCurrentPage;
  }
  const resolvedScrollPosition = rec.scrollPosition !== undefined ? rec.scrollPosition : stateSource?.scrollPosition;
  if (resolvedScrollPosition !== undefined && mapped.scrollPosition === undefined) mapped.scrollPosition = resolvedScrollPosition;
  const resolvedLastOpenedAt =
    typeof rec.lastOpenedAt === 'string' || rec.lastOpenedAt === null ? rec.lastOpenedAt :
    typeof stateSource?.lastOpenedAt === 'string' || stateSource?.lastOpenedAt === null ? stateSource.lastOpenedAt : undefined;
  if (resolvedLastOpenedAt !== undefined && mapped.lastOpenedAt === undefined) mapped.lastOpenedAt = resolvedLastOpenedAt;
  if (mapped.readingState === undefined && (stateSource || hasExplicitUserState)) {
    mapped.readingState = {
      ...(stateSource ?? {}),
      ...(resolvedCurrentPage !== undefined ? { currentPage: resolvedCurrentPage, lastReadPage: resolvedCurrentPage } : {}),
      ...(resolvedScrollPosition !== undefined ? { scrollPosition: resolvedScrollPosition } : {}),
      ...(resolvedLastOpenedAt !== undefined ? { lastOpenedAt: resolvedLastOpenedAt } : {}),
    };
  }

  projectCanonicalBaseFields(mapped, rec, ef);

  const normalizedCollectionIds =
    Array.isArray(mapped.collectionIds) && mapped.collectionIds.length > 0
      ? toStringArray(mapped.collectionIds)
      : Array.isArray(mapped.collections)
        ? mapped.collections
            .map((c: unknown) => getStringField(c, 'collectionId') || getStringField(c, 'id'))
            .filter((id): id is string => Boolean(id))
        : [];

  const retractionDetails = asRecord(mapped.retractionDetails) ?? asRecord(rec.retractionDetails) ?? undefined;
  const noticeUrl =
    getStringField(retractionDetails, 'noticeUrl') ||
    getStringField(rec, 'noticeUrl') ||
    getStringField(mapped, 'noticeUrl');

  const result: Item = Object.assign(
    {},
    EMPTY_BACKEND_ITEM_DEFAULTS,
    mapped,
    {
      collectionIds: normalizedCollectionIds,
      ...(noticeUrl ? { noticeUrl } : {}),
      createdAt: typeof mapped.createdAt === 'string' && mapped.createdAt.trim() ? mapped.createdAt : EMPTY_BACKEND_ITEM_DEFAULTS.createdAt,
      updatedAt: typeof mapped.updatedAt === 'string' && mapped.updatedAt.trim() ? mapped.updatedAt : EMPTY_BACKEND_ITEM_DEFAULTS.updatedAt,
    },
  );

  setMappedItemMeta(result, { isFullBackendItem: true, hasExplicitUserState });
  return result;
}

interface MappedItemMeta {
  isFullBackendItem?: boolean;
  hasExplicitUserState?: boolean;
}

const MAPPED_ITEM_META = new WeakMap<object, MappedItemMeta>();

export function setMappedItemMeta<T extends object>(target: T, meta: MappedItemMeta): T;
export function setMappedItemMeta<T extends object>(target: T | null | undefined, meta: MappedItemMeta): T | null | undefined;
export function setMappedItemMeta<T extends object>(target: T | null | undefined, meta: MappedItemMeta): T | null | undefined {
  if (!target || typeof target !== 'object') return target;
  const current = MAPPED_ITEM_META.get(target) || {};
  MAPPED_ITEM_META.set(target, {
    ...current,
    ...(meta.isFullBackendItem !== undefined ? { isFullBackendItem: meta.isFullBackendItem } : {}),
    ...(meta.hasExplicitUserState !== undefined ? { hasExplicitUserState: meta.hasExplicitUserState } : {}),
  });
  if (meta.isFullBackendItem !== undefined) {
    Object.defineProperty(target, '_isFullBackendItem', { value: meta.isFullBackendItem, enumerable: false, configurable: true, writable: true });
  }
  if (meta.hasExplicitUserState !== undefined) {
    Object.defineProperty(target, '_hasExplicitUserState', { value: meta.hasExplicitUserState, enumerable: false, configurable: true, writable: true });
  }
  return target;
}

export function getMappedItemMeta(source: unknown): MappedItemMeta | undefined {
  if (!isRecord(source)) return undefined;
  const fromMap = MAPPED_ITEM_META.get(source);
  const fullProp = getBooleanField(source, '_isFullBackendItem');
  const explicitProp = getBooleanField(source, '_hasExplicitUserState');
  if (!fromMap && fullProp === undefined && explicitProp === undefined) return undefined;
  return {
    isFullBackendItem: fullProp ?? fromMap?.isFullBackendItem,
    hasExplicitUserState: explicitProp ?? fromMap?.hasExplicitUserState,
  };
}

export function preserveMappedItemFlags<T extends object>(source: unknown, target: T): T {
  if (!source || typeof source !== 'object' || !target || typeof target !== 'object') return target;
  const meta = getMappedItemMeta(source);
  if (meta) setMappedItemMeta(target, meta);
  return target;
}
