/**
 * Presentation Model: Creators & Authors
 *
 * NOTE: The Backend Server (BibliographicUtils, PdfMetadataExtractor,
 * ItemMapper) is the authoritative single source of truth for author splitting,
 * OCR junk cleaning, institution detection, and creator mapping.
 *
 * This file provides lightweight presentation helpers for splitting user
 * input strings in forms, formatting compact names for tables/cards,
 * standardizing author display, and managing structured creator entries.
 */

import { cleanValue, isValidValue, stripLatexMarkup, cleanText } from './metadata/sanitizers';
import { isRecord, toSafeString, getStringField } from './type-guards';
import type { CreatorCredit, CreatorEntry, Item } from '@/features/library/types/core.types';
import { getPrimaryCreatorType } from '@/features/library/domain/metadata/item-type-registry';

interface ParsedCreator { firstName: string; lastName: string; fullName: string; isInstitution?: boolean; }
export type { CreatorEntry };

const INSTITUTION_KEYWORDS = [
  'university', 'universities', 'institute', 'institutes', 'institution', 'institutions', 'consortium', 'consortia', 'collaboration', 'collaborations', 'committee', 'committees', 'organization', 'organizations', 'organisation', 'organisations', 'association', 'associations', 'society', 'societies', 'foundation', 'group', 'groups', 'team', 'council', 'agency', 'agencies', 'department', 'departments', 'ministry', 'laboratory', 'laboratories', 'center', 'centers', 'centre', 'centres', 'network', 'initiative', 'working party', 'investigators', 'commission', 'corporation', 'hospital', 'hospitals', 'inc', 'llc', 'ltd', 'openai', 'deepmind', 'anthropic', 'google', 'microsoft', 'cern', 'nasa', 'ieee',
];

const INSTITUTION_REGEX = new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${INSTITUTION_KEYWORDS.map((kw) => kw.replace(/\s+/g, '\\s+')).join('|')})(?=$|[^\\p{L}\\p{N}])`, 'iu');

export function isInstitutionName(name?: string | null): boolean {
  return Boolean(name && typeof name === 'string' && INSTITUTION_REGEX.test(name));
}

const NOISE_AUTHOR_WORDS = new Set([
  'abstract', 'introduction', 'indexterms', 'keywords', 'keyword', 'references', 'reference', 'bibliography', 'contents', 'tableofcontents', 'acknowledgments', 'acknowledgements', 'correspondence', 'correspondingauthor', 'allrightsreserved', 'copyright', 'unknown', 'anonymous', 'none', 'null', 'undefined', 'etal', 'others', 'andothers', 'visualgeometrygroup',
]);

export function isNoiseAuthorName(raw?: string | null): boolean {
  if (!raw || typeof raw !== 'string') return true;
  const trimmed = raw.trim();
  if (!trimmed || (trimmed.length <= 1 && !/\p{L}/u.test(trimmed))) return true;
  const lower = trimmed.toLowerCase();
  if (lower === 'n/a' || lower === 'n.a.' || lower === 'n.a') return true;
  const collapsed = lower.replace(/[^a-z]/g, '');
  if (collapsed && NOISE_AUTHOR_WORDS.has(collapsed)) return true;
  if (/^(?:department|faculty|school|division|college|lab|laboratory)\s+of\s+|^(?:centre|center)\s+for\s+|department of|university of .+, department of|^(?:institute|university)\s+of\s+[a-z\s]+,\s*(?:department|faculty|school|division)/i.test(lower)) {
    return true;
  }
  return /@/.test(trimmed) || /^https?:\/\//i.test(trimmed);
}

/**
 * Validates whether an author name or name part (firstName, lastName, fullName)
 * is a genuine author token, explicitly preserving valid 2-3 letter surnames
 * like "Na" and "Nil" while rejecting placeholder/noise strings.
 */
function isValidAuthorPart(val?: unknown): boolean {
  return typeof val === 'string' && Boolean(val.trim()) && !isNoiseAuthorName(val.trim());
}

function cleanAuthorPart(val?: unknown): string {
  return isValidAuthorPart(val) ? String(val).trim() : '';
}

export function cleanAuthorName(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  let cleaned = stripLatexMarkup(raw.trim())
    .replace(/<[^>]+@[^>]+>/g, ' ')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, ' ')
    .replace(/^(?:(?:\[?\d+\]?[.)]?|[-•*])\s+|(?:by|author|authors):\s*)/i, '')
    .replace(/\s*\([^)]*\)/gi, '')
    .replace(/^(?:(?:Prof(?:essor)?|Dr|Doctor|Mr|Mrs|Ms)\.?\s+)+/i, '');

  const TRAILING_DEGREE_REGEX = /,\s*(?:Ph\.?\s?D\.?|PHD|Pharm\.?\s?D\.?|M\.?D\.?|M\.?Sc\.?|MSc|M\.?S\.?|M\.?A\.?|B\.?Sc\.?|BSc|B\.?S\.?|B\.?A\.?|MBA|MPH|D\.?Phil\.?|DPhil|F\.?R\.?C\.?S\.?|FAAN|FACP|FRS|FRSE|FIEEE|OBE|CBE)\s*$/i;
  const UNAMBIGUOUS_DEGREE_REGEX = /^,\s*(?:Ph\.?\s?D\.?|PHD|Pharm\.?\s?D\.?|M\.?Sc\.?|MSc|B\.?Sc\.?|BSc|MBA|MPH|D\.?Phil\.?|DPhil|F\.?R\.?C\.?S\.?|FAAN|FACP|FRS|FRSE|FIEEE|OBE|CBE)\s*$/i;
  for (let guard = 0; guard < 4; guard++) {
    const m = cleaned.match(TRAILING_DEGREE_REGEX);
    if (!m || m.index === undefined) break;
    const prefix = cleaned.slice(0, m.index).trim();
    if (!/[\s,]/.test(prefix) && !UNAMBIGUOUS_DEGREE_REGEX.test(m[0])) break;
    cleaned = prefix;
  }

  cleaned = cleaned
    .replace(/(?:[\s,]*[*†‡§^#~]+[\s,]*\d*|[\s,]*\d+[*†‡§^#~,\d]*)+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[,;]+$/, '')
    .trim();

  return isNoiseAuthorName(cleaned) ? '' : cleaned;
}

const GENERATIONAL_SUFFIX_REGEX = /^(?:Jr\.?|Sr\.?|II|III|IV|V|Esq\.?)$/i;
const VIETNAMESE_DIACRITICS_REGEX = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴĐ]/u;

const VIETNAMESE_FAMILY_NAMES = new Set([
  'nguyễn', 'trần', 'lê', 'phạm', 'hoàng', 'huỳnh', 'phan', 'vũ', 'võ', 'đặng', 'bùi', 'đỗ', 'hồ', 'ngô', 'dương', 'lý', 'đinh', 'đoàn', 'lâm', 'trịnh', 'mai', 'đào', 'cao', 'hà', 'lưu', 'lương', 'thái', 'phùng', 'tô', 'vương', 'tạ', 'tống', 'quách', 'nông', 'diệp', 'triệu', 'tiêu', 'khổng', 'nghiêm', 'la', 'tăng', 'trương', 'chu', 'châu', 'tôn', 'vi', 'lục', 'ma', 'bành', 'cù', 'cấn', 'thạch', 'bạch', 'sầm', 'lại', 'hứa', 'kiều', 'mạc', 'cáp', 'thân', 'tào', 'nhan', 'mã', 'chử', 'doãn', 'ân', 'bàng', 'quản', 'đậu', 'phí',
  'nguyen', 'tran', 'le', 'pham', 'hoang', 'huynh', 'phan', 'vu', 'vo', 'dang', 'bui', 'do', 'ho', 'ngo', 'duong', 'ly', 'dinh', 'doan', 'lam', 'trinh', 'dao', 'ha', 'luu', 'luong', 'thai', 'phung', 'to', 'vuong', 'ta', 'tong', 'quach', 'nong', 'diep', 'trieu', 'tieu', 'khong', 'nghiem', 'tang', 'truong', 'chau', 'ton', 'luc', 'banh', 'cu', 'can', 'thach', 'bach', 'sam', 'lai', 'hua', 'kieu', 'mac', 'cap', 'than', 'tao', 'quan', 'dau', 'phi',
]);

const VIETNAMESE_MIDDLE_NAMES = new Set([
  'văn', 'thị', 'hữu', 'đình', 'đức', 'ngọc', 'xuân', 'thanh', 'quang', 'trọng', 'minh', 'hoàng', 'anh', 'hải', 'quốc', 'công', 'kim', 'bảo', 'thu', 'phương', 'hồng', 'thùy', 'thảo', 'mạnh', 'tiến', 'đắc', 'tuấn', 'hùng', 'bá', 'chí',
  'van', 'thi', 'huu', 'dinh', 'duc', 'ngoc', 'xuan', 'trong', 'hoang', 'hai', 'quoc', 'cong', 'bao', 'phuong', 'hong', 'thuy', 'thao', 'manh', 'tien', 'dac', 'tuan', 'hung', 'ba', 'chi',
]);

const VIETNAMESE_COMPOUND_SURNAMES = new Set([
  'nguyễn phúc', 'nguyen phuc', 'tôn thất', 'ton that', 'tôn nữ', 'ton nu', 'âu dương', 'au duong', 'hoàng lê', 'hoang le', 'trần đình', 'tran dinh', 'đặng trần', 'dang tran', 'hồ đắc', 'ho dac', 'lương thế', 'luong the', 'nguyễn đình', 'nguyen dinh', 'nguyễn khoa', 'nguyen khoa', 'phan huy', 'trần huy', 'tran huy', 'vũ đình', 'vu dinh',
]);

const AMBIGUOUS_UNACCENTED_VN_SURNAMES = new Set([
  'le', 'mai', 'ha', 'do', 'la', 'to', 'ma', 'ho', 'ly', 'chu', 'can', 'vi', 'an', 'ta', 'cu', 'ba', 'ca', 'vo', 'vu', 'au', 'lo', 'no', 'ro', 'so', 'po',
]);

const VN_SYLLABLE_REGEX =
  /^(?:ng|nh|tr|ch|gh|gi|kh|ph|qu|th|[bcdghklmnpstvx])?[aeiouy]+(?:ng|nh|ch|[cmnpt])?$/i;

function isVietnameseName(raw?: string | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const normalized = raw.trim().normalize('NFC');
  if (normalized.includes(',')) return false;

  const tokens = normalized.split(/\s+/).filter(Boolean);
  if (tokens.length < 2 || tokens.length > 5) return false;

  const firstToken = tokens[0];
  const secondToken = tokens[1];
  if (!firstToken || !secondToken) return false;

  const firstLower = firstToken.toLowerCase();
  if (!VIETNAMESE_FAMILY_NAMES.has(firstLower)) return false;
  if (VIETNAMESE_DIACRITICS_REGEX.test(normalized)) return true;

  if (tokens.length === 2) {
    if (AMBIGUOUS_UNACCENTED_VN_SURNAMES.has(firstLower)) return false;
    return VN_SYLLABLE_REGEX.test(firstToken) && VN_SYLLABLE_REGEX.test(secondToken);
  }

  if (AMBIGUOUS_UNACCENTED_VN_SURNAMES.has(firstLower)) {
    if (!VIETNAMESE_MIDDLE_NAMES.has(secondToken.toLowerCase())) return false;
  }

  return tokens.every((tok) => VN_SYLLABLE_REGEX.test(tok));
}

const SURNAME_PARTICLES = new Set([
  'van', 'von', 'zu', 'de', 'del', 'della', 'der', 'den', 'des', 'do', 'het', 'ter', 'ten',
  'la', 'le', 'las', 'los', 'du', 'di', 'da', 'dos', 'das', 'bin', 'ibn', 'al', 'el', 'vander', 'vanden',
]);

/**
 * Splits raw author string by typical delimiter tokens (;, newline, or " and ", " & ")
 * and handles both forward and inverted names cleanly.
 */
export function splitAuthorString(rawInput?: string | null): string[] {
  if (!rawInput || typeof rawInput !== 'string') return [];
  const trimmed = rawInput.trim();
  if (!trimmed) return [];

  const lines = trimmed.split(/[\r\n]+/).map((s) => s.trim()).filter(Boolean);
  const result: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine
      .replace(/(?:[,;]\s*|\s+)\b(?:et\s+al\.?|and\s+others)\s*$/i, '')
      .replace(/(?:[\s,]*[*∗⋆†‡§¶^#~]+[\s,]*\d*|[\s,]*\d+[*∗⋆†‡§¶^#~]+)+(?=\s*(?:;|,|\band\b|&|$))/giu, '')
      .trim();
    if (!line) continue;

    if (line.includes(';')) {
      for (const p of line.split(';').map((s) => s.trim()).filter(Boolean)) {
        result.push(...splitAuthorString(p));
      }
      continue;
    }

    if (
      (/\s+and\s+/i.test(line) || /\s*,\s*and\s+/i.test(line) || /\s+&\s+/.test(line)) &&
      !(isInstitutionName(line) && !line.includes(','))
    ) {
      for (const p of line.split(/(?:,\s*and\s+|\s+and\s+|\s+&\s+)/i).map((s) => s.trim()).filter(Boolean)) {
        result.push(...splitAuthorString(p));
      }
      continue;
    }

    if (line.includes(',')) {
      const rawTokens = line.split(',').map((s) => s.trim()).filter(Boolean);
      if (rawTokens.length <= 1) {
        result.push(line.trim());
        continue;
      }

      if (rawTokens.length === 2) {
        const isSuffix = GENERATIONAL_SUFFIX_REGEX.test(rawTokens[1]);
        const firstHasSpace = rawTokens[0].includes(' ');
        const secondHasSpace = rawTokens[1].includes(' ');
        const firstWords = rawTokens[0].split(/\s+/).filter(Boolean);
        const firstWord = firstWords[0];
        const startsWithParticle = firstWords.length >= 2 && Boolean(firstWord && SURNAME_PARTICLES.has(firstWord.toLowerCase()));
        const secondIsSingleGivenOrInitials = !secondHasSpace || /^[A-Z]\.?\s+[A-Z]\.?$/.test(rawTokens[1]);

        if (isSuffix || startsWithParticle) {
          result.push(line.trim());
        } else if (firstHasSpace && secondHasSpace && !secondIsSingleGivenOrInitials) {
          result.push(rawTokens[0], rawTokens[1]);
        } else {
          result.push(line.trim());
        }
        continue;
      }

      const isEven = rawTokens.length % 2 === 0;
      let looksLikeInvertedPairs = isEven;
      if (isEven) {
        for (let i = 0; i < rawTokens.length; i += 2) {
          if ((rawTokens[i] ?? '').includes(' ') || !rawTokens[i + 1]) {
            looksLikeInvertedPairs = false;
            break;
          }
        }
      }

      if (looksLikeInvertedPairs) {
        for (let i = 0; i < rawTokens.length; i += 2) {
          result.push(`${rawTokens[i]}, ${rawTokens[i + 1]}`);
        }
      } else {
        result.push(...rawTokens);
      }
      continue;
    }

    if (/[*∗⋆†‡§¶]/.test(line)) {
      const parts = line
        .split(/(?:[\s,]*[*∗⋆†‡§¶]+\s*)+/u)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2 && !/^\d+$/.test(s));
      if (parts.length > 1) {
        for (const p of parts) {
          result.push(...splitAuthorString(p));
        }
        continue;
      }
    }

    result.push(line.trim());
  }

  return result.map(cleanAuthorName).filter(Boolean);
}

/**
 * Lightweight helper to parse an author input string into firstName / lastName.
 * Handles "LastName, FirstName" or "FirstName LastName", nobiliary particles ("van der Maaten"),
 * generational suffixes, and institutions.
 */
export function parseCreatorName(rawName: string): ParsedCreator {
  if (!rawName || typeof rawName !== 'string') return { firstName: '', lastName: '', fullName: '', isInstitution: false };
  const trimmed = stripLatexMarkup(rawName.trim());
  if (!trimmed) return { firstName: '', lastName: '', fullName: '', isInstitution: false };
  if (isInstitutionName(trimmed)) return { firstName: '', lastName: '', fullName: trimmed, isInstitution: true };

  const vTokens = trimmed.split(/\s+/);
  const lastVToken = vTokens[vTokens.length - 1] ?? '';
  if (
    !trimmed.includes(',') &&
    vTokens.length >= 2 &&
    /^[A-Z]{1,3}$/.test(lastVToken) &&
    !/^(?:II|III|IV)$/.test(lastVToken) &&
    vTokens.slice(0, -1).some((t) => !SURNAME_PARTICLES.has(t.toLowerCase()) && /^\p{Lu}[\p{L}'’-]*$/u.test(t) && /\p{Ll}/u.test(t))
  ) {
    const initials = lastVToken;
    const lastName = vTokens.slice(0, -1).join(' ');
    const firstName = initials.split('').map((c) => `${c}.`).join(' ');
    return { firstName, lastName, fullName: `${firstName} ${lastName}`, isInstitution: false };
  }

  if (!trimmed.includes(',') && isVietnameseName(trimmed)) {
    const vnTokens = trimmed.split(/\s+/).filter(Boolean);
    if (vnTokens.length >= 3) {
      const potentialCompound = `${vnTokens[0]} ${vnTokens[1]}`.toLowerCase();
      if (VIETNAMESE_COMPOUND_SURNAMES.has(potentialCompound)) {
        return { firstName: vnTokens.slice(2).join(' '), lastName: `${vnTokens[0]} ${vnTokens[1]}`, fullName: trimmed, isInstitution: false };
      }
    }
    return { firstName: vnTokens.slice(1).join(' '), lastName: vnTokens[0] || '', fullName: trimmed, isInstitution: false };
  }

  const genMatch = trimmed.match(/^(.*?),\s*(Jr\.?|Sr\.?|II|III|IV|V|Esq\.?)$/i);
  if (genMatch) {
    const coreName = (genMatch[1] ?? '').trim();
    const suffix = (genMatch[2] ?? '').trim();
    const tokens = coreName.split(/\s+/);
    const lastToken = tokens.pop() || '';
    return { firstName: tokens.join(' '), lastName: `${lastToken} ${suffix}`.trim(), fullName: `${coreName} ${suffix}`, isInstitution: false };
  }

  if (trimmed.includes(',')) {
    const parts = trimmed.split(',').map((p) => p.trim());
    const lastName = parts[0] || '';
    const firstName = parts.slice(1).join(' ') || '';
    return { firstName, lastName, fullName: firstName ? `${firstName} ${lastName}` : lastName, isInstitution: false };
  }

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  if (tokens.length === 1) {
    const onlyToken = tokens[0] ?? '';
    return { firstName: '', lastName: onlyToken, fullName: onlyToken, isInstitution: false };
  }

  const lastParts = [tokens.pop() || ''];
  while (tokens.length > 1 && SURNAME_PARTICLES.has((tokens[tokens.length - 1] ?? '').toLowerCase())) {
    const popped = tokens.pop();
    if (popped) lastParts.unshift(popped);
  }
  const lastName = lastParts.join(' ');
  const firstName = tokens.join(' ');
  return { firstName, lastName, fullName: `${firstName} ${lastName}`, isInstitution: false };
}

export const parseAuthorName = parseCreatorName;

interface RawCreatorLike {
  creatorType?: string;
  name?: string;
  fullName?: string;
  firstName?: string | null;
  lastName?: string | null;
  given?: string | null;
  family?: string | null;
  fieldMode?: number;
  [key: string]: unknown;
}

function extractCreatorDisplayNameFromRecord(c: Record<string, unknown>): string {
  const fieldMode = typeof c.fieldMode === 'number' ? c.fieldMode : undefined;
  const name = getStringField(c, 'name') || '';
  const fullName = getStringField(c, 'fullName') || '';
  const firstName = getStringField(c, 'firstName') || '';
  const lastName = getStringField(c, 'lastName') || '';
  const given = getStringField(c, 'given') || '';
  const family = getStringField(c, 'family') || '';
  if (fieldMode === 1) {
    return stripLatexMarkup((name || fullName || lastName || family || '').trim());
  }
  if (firstName || lastName || given || family) {
    const first = stripLatexMarkup((firstName || given || '').trim());
    const last = stripLatexMarkup((lastName || family || '').trim());
    const explicitFull = stripLatexMarkup((fullName || name || '').trim());
    if (explicitFull && !explicitFull.includes(',') && first && last && explicitFull.includes(first) && explicitFull.includes(last)) {
      return explicitFull;
    }
    const vnCandidate = [last, first].filter(Boolean).join(' ');
    if (
      first &&
      last &&
      (VIETNAMESE_DIACRITICS_REGEX.test(vnCandidate) || isVietnameseName(vnCandidate)) &&
      VIETNAMESE_FAMILY_NAMES.has(last.split(/\s+/)[0]?.toLowerCase() || '')
    ) {
      return vnCandidate;
    }
    return [first, last].filter(Boolean).join(' ');
  }
  return stripLatexMarkup((fullName || name || '').trim());
}

function appendNormalizedCreatorEntries(entries: readonly unknown[], target: string[]): void {
  for (const entry of entries) {
    if (!entry) continue;
    if (typeof entry === 'string') {
      if (!entry.trim()) continue;
      for (const s of splitAuthorString(entry)) {
        const parsed = parseCreatorName(s);
        const full = (parsed.fullName || s).trim();
        if (full && !isNoiseAuthorName(full)) target.push(full);
      }
    } else if (isRecord(entry)) {
      const extracted = extractCreatorDisplayNameFromRecord(entry);
      if (extracted && !isNoiseAuthorName(extracted)) target.push(extracted);
    }
  }
}

/**
 * Extracts and normalizes authors array for UI presentation.
 * Supports string arrays and structured creator objects across imported bibliographic records.
 */
export function normalizeAuthors(
  rawAuthors?: unknown,
  creators?: Array<RawCreatorLike> | null,
  contributors?: Array<RawCreatorLike> | null,
): string[] {
  if (rawAuthors && typeof rawAuthors === 'object' && !Array.isArray(rawAuthors)) {
    const candidate = rawAuthors as {
      authors?: unknown;
      creators?: RawCreatorLike[];
      contributors?: RawCreatorLike[];
    };
    if (
      candidate.authors !== undefined ||
      candidate.creators !== undefined ||
      candidate.contributors !== undefined
    ) {
      return normalizeAuthors(candidate.authors, candidate.creators, candidate.contributors);
    }
  }

  if (Array.isArray(rawAuthors) && rawAuthors.length > 0) {
    const list: string[] = [];
    appendNormalizedCreatorEntries(rawAuthors, list);
    if (list.length > 0) return list;
  } else if (typeof rawAuthors === 'string' && rawAuthors.trim()) {
    return splitAuthorString(rawAuthors).map((s) => parseCreatorName(s).fullName || s);
  }

  const creatorList =
    Array.isArray(creators) && creators.length > 0
      ? creators
      : Array.isArray(contributors) && contributors.length > 0
        ? contributors
        : [];

  if (creatorList.length > 0) {
    const names: string[] = [];
    appendNormalizedCreatorEntries(creatorList, names);
    if (names.length > 0) return names;
  }

  return [];
}

/**
 * Formats authors into a standard compact academic display string.
 */
export function formatCreatorCompact(authors?: string[] | null): string {
  if (!authors || !Array.isArray(authors) || authors.length === 0) return '';
  const clean = authors.filter(Boolean);
  if (clean.length === 0) return '';
  if (clean.length === 1) return clean[0] ?? '';
  if (clean.length === 2) return `${clean[0]} & ${clean[1]}`;
  return `${clean[0]} et al.`;
}

/**
 * Canonical helper to extract and format authors summary from a `LibraryItem`,
 * uniformly handling `creators`, `contributors`, and `authors`.
 */
export function getItemAuthorsSummary(
  item: unknown,
  maxAuthors = 3,
): string {
  if (!item) return '—';
  const rawList = normalizeAuthors(item);
  if (!rawList || rawList.length === 0) return '—';

  const cleaned = rawList
    .map((name) => {
      const clean = cleanText(name);
      if (!clean) return '';
      if (clean.includes(',')) {
        const parsed = parseCreatorName(clean);
        return parsed.fullName || clean;
      }
      return clean;
    })
    .filter(Boolean);

  if (cleaned.length === 0) return '—';
  if (cleaned.length <= maxAuthors) return cleaned.join(', ');
  return `${cleaned.slice(0, maxAuthors).join(', ')} et al.`;
}

/** Parse & sanitize creators array into structured list */
export function parseCreators(item: Item, defaultRoleOverride?: string): CreatorEntry[] {
  const hasExplicitCreatorsArray = Array.isArray(item.creators);
  const rawCreators = hasExplicitCreatorsArray
    ? item.creators.length > 0
      ? item.creators
      : Array.isArray(item.authors) && item.authors.length === 0
        ? []
        : item.contributors
    : item.contributors;
  if (Array.isArray(rawCreators) && rawCreators.length > 0) {
    const parsedCreators: CreatorEntry[] = [];
    for (const rawCreatorItem of rawCreators) {
      const creatorType = rawCreatorItem.creatorType || defaultRoleOverride || 'author';
      const givenField = getStringField(rawCreatorItem, 'given');
      const familyField = getStringField(rawCreatorItem, 'family');
      const firstName = cleanAuthorPart(rawCreatorItem.firstName || givenField);
      const lastName = cleanAuthorPart(rawCreatorItem.lastName || familyField);
      const shortName = cleanValue(rawCreatorItem.shortName || undefined);
      let creatorName = cleanAuthorPart(rawCreatorItem.name || rawCreatorItem.fullName);
      if (!creatorName && (firstName || lastName)) {
        creatorName = [lastName, firstName].filter(Boolean).join(', ');
      } else if (
        rawCreatorItem.fieldMode !== 1 &&
        firstName &&
        lastName &&
        lastName.includes(' ') &&
        !creatorName.includes(',')
      ) {
        creatorName = `${lastName}, ${firstName}`;
      }

      const isSingleFieldInstitution =
        rawCreatorItem.fieldMode === 1 ||
        (rawCreatorItem.fieldMode === undefined &&
          !firstName &&
          Boolean(creatorName || lastName) &&
          isInstitutionName(creatorName || lastName));
      const fieldMode = isSingleFieldInstitution ? 1 : (rawCreatorItem.fieldMode ?? 0);

      const hasStructuredName = Boolean(
        rawCreatorItem.firstName ||
          rawCreatorItem.lastName ||
          givenField ||
          familyField ||
          rawCreatorItem.fieldMode === 1,
      );

      if (creatorName) {
        const splitNameParts =
          fieldMode === 1 || hasStructuredName ? [creatorName] : splitAuthorString(creatorName);
        if (splitNameParts.length > 1) {
          for (const authorPart of splitNameParts) {
            const parsed = parseCreatorName(authorPart);
            parsedCreators.push({
              creatorType,
              name: authorPart,
              fieldMode: parsed.isInstitution ? 1 : 0,
              firstName: parsed.isInstitution ? undefined : parsed.firstName || undefined,
              lastName: parsed.isInstitution ? authorPart : parsed.lastName || undefined,
            });
          }
        } else {
          parsedCreators.push({
            creatorType,
            name: creatorName,
            fieldMode,
            firstName: fieldMode === 1 ? undefined : firstName || undefined,
            lastName: fieldMode === 1 ? lastName || creatorName : lastName || undefined,
            shortName: shortName || undefined,
          });
        }
      } else {
        parsedCreators.push({
          creatorType,
          name: '',
          fieldMode,
          firstName: fieldMode === 1 ? undefined : firstName || undefined,
          lastName: lastName || undefined,
          shortName: shortName || undefined,
        });
      }
    }
    if (parsedCreators.length > 0) return parsedCreators;
  }

  if (
    hasExplicitCreatorsArray &&
    item.creators.length === 0 &&
    Array.isArray(item.authors) &&
    item.authors.length === 0
  ) {
    return [];
  }

  const normalizedAuthorList = normalizeAuthors(
    item.authors,
    item.creators,
    hasExplicitCreatorsArray ? undefined : item.contributors,
  );
  if (normalizedAuthorList.length > 0) {
    const defaultRole = defaultRoleOverride || getPrimaryCreatorType(item.itemType) || 'author';
    return normalizedAuthorList.map((authorName) => {
      const parsed = parseCreatorName(authorName || '');
      return {
        creatorType: defaultRole,
        name: authorName || '',
        fieldMode: parsed.isInstitution ? 1 : 0,
        firstName: parsed.isInstitution ? undefined : parsed.firstName || undefined,
        lastName: parsed.isInstitution ? authorName || undefined : parsed.lastName || undefined,
      };
    });
  }

  return [];
}

/** Compare two creator arrays for semantic equality to prevent redundant mutations */
export function areCreatorsEqual(
  firstCreators: CreatorEntry[],
  secondCreators: CreatorEntry[],
): boolean {
  const normalizedFirst = firstCreators.filter((c) => c.name.trim().length > 0);
  const normalizedSecond = secondCreators.filter((c) => c.name.trim().length > 0);
  if (normalizedFirst.length !== normalizedSecond.length) return false;

  for (let i = 0; i < normalizedFirst.length; i += 1) {
    const first = normalizedFirst[i];
    const second = normalizedSecond[i];
    if (!first || !second) return false;
    if ((first.creatorType || 'author') !== (second.creatorType || 'author')) return false;
    if ((first.fieldMode ?? 0) !== (second.fieldMode ?? 0)) return false;
    if (first.name.trim() !== second.name.trim()) return false;
    if ((first.shortName || '').trim() !== (second.shortName || '').trim()) return false;
  }

  return true;
}

/** Convert CreatorEntry items into strongly typed CreatorCredit items for Item */
export function toItemCreators(
  creatorEntries: CreatorEntry[],
): Array<CreatorCredit & { orderIndex: number; creatorType: string; fieldMode: number; fullName: string }> {
  return creatorEntries.map((creatorEntry, indexPosition) => {
    const trimmedName = creatorEntry.name.trim();
    let firstName = creatorEntry.firstName;
    let lastName = creatorEntry.lastName;

    if (creatorEntry.fieldMode === 1) {
      firstName = '';
      lastName = trimmedName;
    } else if (trimmedName) {
      const combinedForward = [firstName, lastName].filter(Boolean).join(' ').trim();
      const combinedInverted = [lastName, firstName].filter(Boolean).join(', ').trim();
      const matchesExisting =
        Boolean(firstName || lastName) && (trimmedName === combinedForward || trimmedName === combinedInverted);
      if (!matchesExisting) {
        const parsed = parseCreatorName(trimmedName);
        firstName = parsed.firstName;
        lastName = parsed.lastName;
      }
    }

    return {
      orderIndex: indexPosition,
      creatorType: creatorEntry.creatorType || 'author',
      fieldMode: creatorEntry.fieldMode ?? 0,
      fullName: trimmedName,
      name: trimmedName,
      firstName: firstName || undefined,
      lastName: lastName || undefined,
      shortName: creatorEntry.shortName?.trim() || undefined,
    };
  });
}

/**
 * Builds a canonical multi-field update patch for an Item's creators,
 * keeping `authors`, `editors`, `creators`, `contributors`, and `extraFields` synchronized.
 */
export function buildCanonicalCreatorsPatch(
  item: Item,
  updatedCreators: CreatorEntry[],
  primaryCreatorType?: string,
): Partial<Item> {
  const nextCreators = updatedCreators.filter((c) => c.name.trim().length > 0);
  const currentItemType = item.itemType || 'journalArticle';
  const primaryRoleDef = (primaryCreatorType || getPrimaryCreatorType(currentItemType) || 'author').toLowerCase();

  const isAuthorRole = (role?: string): boolean => {
    const r = (role || 'author').trim().toLowerCase();
    return r === primaryRoleDef || r === 'author' || r === 'bookauthor';
  };

  const primaryCreatorNames = nextCreators
    .filter((creatorItem) => isAuthorRole(creatorItem.creatorType || primaryRoleDef))
    .map((creatorItem) => creatorItem.name.trim())
    .filter(Boolean);

  const editorNames = nextCreators
    .filter((creatorItem) => (creatorItem.creatorType || '').toLowerCase() === 'editor')
    .map((creatorItem) => creatorItem.name.trim())
    .filter(Boolean);

  const finalAuthors =
    primaryCreatorNames.length > 0
      ? primaryCreatorNames
      : nextCreators
          .filter((creatorItem) => !creatorItem.creatorType || !creatorItem.creatorType.trim())
          .map((creatorItem) => creatorItem.name.trim())
          .filter(Boolean);

  const structuredCreators = nextCreators.length ? toItemCreators(nextCreators) : [];
  const currentExtraFields = isRecord(item.extraFields) ? item.extraFields : {};

  return {
    ...(item.itemType ? { itemType: item.itemType } : {}),
    authors: nextCreators.length ? finalAuthors : [],
    editors: nextCreators.length ? editorNames : [],
    creators: structuredCreators,
    contributors: structuredCreators,
    ...(structuredCreators.length === 0
      ? { extraFields: { ...currentExtraFields, creators: null, contributors: null } }
      : 'creators' in currentExtraFields || 'contributors' in currentExtraFields
        ? { extraFields: { ...currentExtraFields, creators: structuredCreators, contributors: structuredCreators } }
        : {}),
    silent: true,
  };
}

/**
 * Converts a raw authors array or string into structured Creator objects,
 * preserving `fieldMode: 1` for institutional creators.
 */
export function buildStructuredCreatorsFromAuthors(rawAuthors: unknown): Array<Record<string, unknown>> {
  const hasValidAuthors = Array.isArray(rawAuthors)
    ? rawAuthors.some((v) => isValidValue(v) || isValidAuthorPart(v))
    : isValidValue(rawAuthors) || isValidAuthorPart(rawAuthors);
  if (!hasValidAuthors) return [];
  const rawList = Array.isArray(rawAuthors)
    ? rawAuthors
    : typeof rawAuthors === 'string'
      ? splitAuthorString(rawAuthors)
      : [];
  const structured: Array<Record<string, unknown>> = [];
  rawList.forEach((entry, idx) => {
    if (!entry) return;
    if (typeof entry === 'string') {
      const parsed = parseCreatorName(entry);
      const fullName = (parsed.fullName || entry).trim();
      if (!fullName) return;
      structured.push({
        firstName: parsed.isInstitution ? '' : parsed.firstName || '',
        lastName: parsed.isInstitution ? fullName : parsed.lastName || fullName,
        fullName,
        fieldMode: parsed.isInstitution ? 1 : 0,
        creatorType: 'author',
        orderIndex: idx,
      });
    } else if (isRecord(entry)) {
      const firstName = toSafeString(entry.firstName ?? entry.given ?? '').trim();
      const lastName = toSafeString(entry.lastName ?? entry.family ?? '').trim();
      const fullName = toSafeString(
        entry.fullName ?? entry.name ?? [firstName, lastName].filter(Boolean).join(' '),
      ).trim();
      const isInst = entry.fieldMode === 1 || (!firstName && isInstitutionName(fullName || lastName));
      structured.push({
        ...entry,
        firstName: isInst ? '' : firstName,
        lastName: isInst ? lastName || fullName : lastName,
        fullName,
        fieldMode: typeof entry.fieldMode === 'number' ? entry.fieldMode : isInst ? 1 : 0,
        creatorType: toSafeString(entry.creatorType ?? entry.role ?? 'author').trim() || 'author',
        orderIndex: typeof entry.orderIndex === 'number' ? entry.orderIndex : idx,
      });
    }
  });
  return structured;
}
