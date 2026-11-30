/**
 * bib-parser.ts
 *
 * Canonical BibTeX `BibEntry` domain model, O(N) sticky-regex balanced-group AST/form parser,
 * surgical byte-span entry mutators, non-prose span scanner, and `bibtex-tidy` serializer.
 */

import { tidy } from 'bibtex-tidy';
import { isEscapedAt, readBalancedGroup } from './latex-scanner';

const BIBTEX_TIDY_OPTIONS = {
  space: 2,
  curly: true,
  align: false,
  blankLines: true,
  trailingCommas: false,
  escape: false,
  lowercase: true,
  removeEmptyFields: true,
  removeDuplicateFields: false,
  encodeUrls: false,
} as const;

export const BIB_PROSE_FIELDS: ReadonlySet<string> = new Set([
  'title',
  'booktitle',
  'abstract',
  'note',
  'annote',
  'review',
]);

export interface BibEntry {
  key: string;
  type: string;
  title?: string;
  authors?: string[];
  author?: string;
  year?: string;
  journal?: string;
  booktitle?: string;
  doi?: string;
  abstract?: string;
  volume?: string;
  number?: string;
  pages?: string;
  publisher?: string;
  url?: string;
  source?: 'bib' | 'library' | 'server';
  sourceFile: string;
  raw?: string;
  rawText?: string;
  rawStart?: number;
  rawEnd?: number;
  collectionId?: string | null;
  collectionIds?: string[];
  isRetracted?: boolean;
  retractionReason?: string;
  retractionNature?: string;
  retractionNoticeUrl?: string;
}

export interface BibFormEntry {
  id: string;
  type: string;
  key: string;
  fields: Record<string, string>;
  rawStart?: number;
  rawEnd?: number;
}

export interface ParsedBibDocument {
  /** Preserved non-entry blocks (`%` comments, `@string`, `@preamble`, `@comment`) */
  preambleBlocks: string[];
  entries: BibFormEntry[];
}

interface ScannedBibField {
  readonly name: string;
  readonly fieldStart: number;
  readonly valueStart: number;
  readonly valueEnd: number;
  readonly innerValue: string;
  readonly delimiter: 'brace' | 'quote' | 'bare';
}

function unescapeQuotedBibValue(inner: string): string {
  if (!inner.includes('\\"')) return inner;
  const chunks: string[] = [];
  let cursor = 0;
  for (let i = 0; i < inner.length; i++) {
    if (inner[i] === '\\' && inner[i + 1] === '"' && !isEscapedAt(inner, i)) {
      if (i > cursor) chunks.push(inner.slice(cursor, i));
      chunks.push('"');
      i++;
      cursor = i + 1;
    }
  }
  if (cursor < inner.length) chunks.push(inner.slice(cursor));
  return chunks.join('');
}

function scanEntryFields(body: string, bodyOffset = 0, startIndex = 0): ScannedBibField[] {
  const fields: ScannedBibField[] = [];
  let i = startIndex;
  const len = body.length;

  while (i < len) {
    while (i < len && /[\s,]/.test(body[i]!)) i++;
    if (i >= len) break;

    if (body[i] === '%') {
      while (i < len && body[i] !== '\n') i++;
      continue;
    }

    const nameStart = i;
    while (i < len && /[a-zA-Z0-9_-]/.test(body[i]!)) i++;
    const name = body.slice(nameStart, i).trim().toLowerCase();
    while (i < len && /\s/.test(body[i]!)) i++;
    if (!name || body[i] !== '=') {
      while (i < len && body[i] !== ',' && body[i] !== '\n') i++;
      continue;
    }
    i++; // skip '='
    while (i < len && /\s/.test(body[i]!)) i++;
    if (i >= len) break;

    const valStart = i;
    if (body[i] === '{') {
      const group = readBalancedGroup(body, i);
      if (!group) break;
      fields.push({
        name,
        fieldStart: bodyOffset + nameStart,
        valueStart: bodyOffset + valStart,
        valueEnd: bodyOffset + group.closeIndex + 1,
        innerValue: group.inner,
        delimiter: 'brace',
      });
      i = group.closeIndex + 1;
    } else if (body[i] === '"') {
      const group = readBalancedGroup(body, i);
      if (!group) break;
      fields.push({
        name,
        fieldStart: bodyOffset + nameStart,
        valueStart: bodyOffset + valStart,
        valueEnd: bodyOffset + group.closeIndex + 1,
        innerValue: unescapeQuotedBibValue(group.inner),
        delimiter: 'quote',
      });
      i = group.closeIndex + 1;
    } else {
      while (i < len && body[i] !== ',' && body[i] !== '\n') i++;
      fields.push({
        name,
        fieldStart: bodyOffset + nameStart,
        valueStart: bodyOffset + valStart,
        valueEnd: bodyOffset + i,
        innerValue: body.slice(valStart, i).trim(),
        delimiter: 'bare',
      });
    }
  }

  return fields;
}

const RE_BIB_ENTRY_START = /@([a-zA-Z]+)\s*([{(])/g;
const RE_BIB_HEADER_STICKY = /@([a-zA-Z]+)\s*([{(])/y;
const RE_LOOSE_FIELD_ASSIGN = /\b([a-zA-Z][a-zA-Z0-9_-]*)\s*=\s*/g;
const RE_LOOSE_BIB_HINT =
  /^\s*(?:author|title|journal|booktitle|year|pages|doi|url|publisher|editor|volume|number)\s*=/im;

/**
 * Scans `.bib` source and returns non-prose `[from, to)` character spans for O(N) spellcheck masking.
 */
export function scanBibNonProseRanges(source: string): Array<{ from: number; to: number }> {
  const ranges: Array<{ from: number; to: number }> = [];
  const hasAt = source.includes('@');
  if (!hasAt && (!source.includes('=') || source.includes('\\begin{document}') || !RE_LOOSE_BIB_HINT.test(source))) {
    return ranges;
  }

  let coveredUntil = 0;

  if (hasAt) {
    RE_BIB_ENTRY_START.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = RE_BIB_ENTRY_START.exec(source)) !== null) {
      if (m.index < coveredUntil) continue;
      const type = m[1]!.toLowerCase();
      const openIdx = m.index + m[0].length - 1;
      const group = readBalancedGroup(source, openIdx, { allowTopLevelQuotes: true });
      if (!group) continue;

      if (type === 'string' || type === 'preamble' || type === 'comment') {
        ranges.push({ from: m.index, to: group.closeIndex + 1 });
        coveredUntil = group.closeIndex + 1;
        RE_BIB_ENTRY_START.lastIndex = coveredUntil;
        continue;
      }

      const commaRel = group.inner.indexOf(',');
      if (commaRel === -1) {
        ranges.push({ from: m.index, to: group.closeIndex + 1 });
        coveredUntil = group.closeIndex + 1;
        RE_BIB_ENTRY_START.lastIndex = coveredUntil;
        continue;
      }

      const bodyOffset = group.contentStart;
      ranges.push({ from: m.index, to: group.contentStart + commaRel + 1 });

      for (const field of scanEntryFields(group.inner, bodyOffset, commaRel + 1)) {
        if (BIB_PROSE_FIELDS.has(field.name)) {
          ranges.push({ from: field.fieldStart, to: field.valueStart });
        } else {
          ranges.push({ from: field.fieldStart, to: field.valueEnd });
        }
      }

      coveredUntil = group.closeIndex + 1;
      RE_BIB_ENTRY_START.lastIndex = coveredUntil;
    }
  }

  if (ranges.length === 0 && !source.includes('\\begin{document}') && RE_LOOSE_BIB_HINT.test(source)) {
    RE_LOOSE_FIELD_ASSIGN.lastIndex = 0;
    let fm: RegExpExecArray | null;
    while ((fm = RE_LOOSE_FIELD_ASSIGN.exec(source)) !== null) {
      const name = fm[1]!.toLowerCase();
      const valStart = fm.index + fm[0].length;
      if (BIB_PROSE_FIELDS.has(name)) {
        ranges.push({ from: fm.index, to: valStart });
        continue;
      }
      if (valStart >= source.length) break;
      let valEnd = valStart;
      if (source[valStart] === '{' || source[valStart] === '"') {
        const grp = readBalancedGroup(source, valStart);
        if (!grp) continue;
        valEnd = grp.closeIndex + 1;
      } else {
        while (valEnd < source.length && /[a-zA-Z0-9._:-]/.test(source[valEnd]!)) valEnd++;
      }
      if (valEnd > fm.index) {
        ranges.push({ from: fm.index, to: valEnd });
        RE_LOOSE_FIELD_ASSIGN.lastIndex = valEnd;
      }
    }
  }

  return ranges;
}

/**
 * Parses a `.bib` file into structured `BibFormEntry[]` (with exact `rawStart`/`rawEnd` byte spans)
 * + preserved preamble/comment blocks in O(N) time without per-`@` substring slicing.
 */
export function parseBibDocument(raw: string): ParsedBibDocument {
  const preambleBlocks: string[] = [];
  const entries: BibFormEntry[] = [];
  if (!raw || !raw.trim()) return { preambleBlocks, entries };

  let i = 0;
  const len = raw.length;
  let seq = 0;

  while (i < len) {
    while (i < len && /\s/.test(raw[i]!)) i++;
    if (i >= len) break;

    if (raw[i] === '%') {
      const start = i;
      while (i < len && raw[i] !== '\n') i++;
      preambleBlocks.push(raw.slice(start, i).trimEnd());
      continue;
    }

    if (raw[i] !== '@') {
      const nextAt = raw.indexOf('@', i);
      const chunk = (nextAt === -1 ? raw.slice(i) : raw.slice(i, nextAt)).trim();
      if (chunk) preambleBlocks.push(chunk);
      if (nextAt === -1) break;
      i = nextAt;
      continue;
    }

    const entryStart = i;
    RE_BIB_HEADER_STICKY.lastIndex = i;
    const headerMatch = RE_BIB_HEADER_STICKY.exec(raw);
    if (!headerMatch) {
      const nextAt = raw.indexOf('@', i + 1);
      const malformedChunk = (nextAt === -1 ? raw.slice(i) : raw.slice(i, nextAt)).trim();
      if (malformedChunk) preambleBlocks.push(malformedChunk);
      if (nextAt === -1) break;
      i = nextAt;
      continue;
    }

    const type = headerMatch[1]!.toLowerCase();
    const openIdx = i + headerMatch[0].length - 1;
    const group = readBalancedGroup(raw, openIdx, { allowTopLevelQuotes: true });
    if (!group) {
      preambleBlocks.push(raw.slice(entryStart).trim());
      break;
    }

    const entryEnd = group.closeIndex + 1;
    if (type === 'string' || type === 'preamble' || type === 'comment') {
      preambleBlocks.push(raw.slice(entryStart, entryEnd).trim());
      i = entryEnd;
      continue;
    }

    const commaIdx = group.inner.indexOf(',');
    if (commaIdx === -1) {
      preambleBlocks.push(raw.slice(entryStart, entryEnd).trim());
      i = entryEnd;
      continue;
    }

    const key = group.inner.slice(0, commaIdx).trim();
    const fields: Record<string, string> = {};

    for (const f of scanEntryFields(group.inner, 0, commaIdx + 1)) {
      let value = f.innerValue.replace(/\s+/g, ' ').trim();
      if (f.name === 'pages' || f.name === 'page') {
        value = value.replace(/\s*[\u2013\u2014]\s*/g, '--');
      }
      if (value) {
        fields[f.name] = value;
      }
    }

    entries.push({
      id: `bib-${seq++}-${key || 'entry'}`,
      type,
      key,
      fields,
      rawStart: entryStart,
      rawEnd: entryEnd,
    });
    i = entryEnd;
  }

  return { preambleBlocks, entries };
}

export function serializeBibEntry(entry: BibFormEntry): string {
  const cleanType = (entry.type || 'article').trim().toLowerCase() || 'article';
  const cleanKey = (entry.key || 'untitled').trim() || 'untitled';
  const fieldLines: string[] = [];

  for (const [k, rawVal] of Object.entries(entry.fields)) {
    const name = k.trim().toLowerCase();
    let val = (rawVal ?? '').replace(/\s+/g, ' ').trim();
    if (!name || !val) continue;
    if (name === 'pages' || name === 'page') {
      val = val.replace(/\s*[\u2013\u2014]\s*/g, '--');
    }
    fieldLines.push(`  ${name} = {${val}}`);
  }

  const lines = [`@${cleanType}{${cleanKey},`];
  for (let idx = 0; idx < fieldLines.length; idx++) {
    const suffix = idx < fieldLines.length - 1 ? ',' : '';
    lines.push(`${fieldLines[idx]}${suffix}`);
  }
  lines.push('}');
  return lines.join('\n');
}

/**
 * Surgically replaces ONLY the `[rawStart, rawEnd)` span of `entryId` in `rawSource`
 * without running `bibtex-tidy` across co-authors' untouched entries.
 */
export function replaceBibEntryInSource(
  rawSource: string,
  entryId: string,
  serializedEntry: string,
  parsedDoc?: ParsedBibDocument,
): string {
  const doc = parsedDoc ?? parseBibDocument(rawSource);
  const target = doc.entries.find((e) => e.id === entryId || e.key === entryId);
  if (
    !target ||
    typeof target.rawStart !== 'number' ||
    typeof target.rawEnd !== 'number' ||
    target.rawStart < 0 ||
    target.rawEnd > rawSource.length ||
    target.rawStart > target.rawEnd
  ) {
    return rawSource;
  }
  return `${rawSource.slice(0, target.rawStart)}${serializedEntry}${rawSource.slice(target.rawEnd)}`;
}

/**
 * Surgically deletes a single `@entry{...}` span from `rawSource` while keeping surrounding formatting intact.
 */
export function deleteBibEntryInSource(
  rawSource: string,
  entryId: string,
  parsedDoc?: ParsedBibDocument,
): string {
  const doc = parsedDoc ?? parseBibDocument(rawSource);
  const target = doc.entries.find((e) => e.id === entryId || e.key === entryId);
  if (
    !target ||
    typeof target.rawStart !== 'number' ||
    typeof target.rawEnd !== 'number' ||
    target.rawStart < 0 ||
    target.rawEnd > rawSource.length
  ) {
    return rawSource;
  }
  let end = target.rawEnd;
  while (end < rawSource.length && (rawSource[end] === ' ' || rawSource[end] === '\t' || rawSource[end] === '\r')) {
    end++;
  }
  if (rawSource[end] === '\n') end++;
  if (rawSource[end] === '\r') end++;
  if (rawSource[end] === '\n') end++;
  return `${rawSource.slice(0, target.rawStart)}${rawSource.slice(end)}`;
}

/**
 * Appends a single canonical BibTeX entry block to `rawSource` without reformatting existing entries.
 */
export function appendBibEntryToSource(rawSource: string, serializedEntry: string): string {
  const trimmedEnd = rawSource.replace(/\s+$/, '');
  if (!trimmedEnd) return `${serializedEntry}\n`;
  return `${trimmedEnd}\n\n${serializedEntry}\n`;
}

function normalizeBibFieldsForTidy(raw: string): string {
  if (!raw.includes('@')) return raw;
  const edits: Array<{ from: number; to: number; replacement: string }> = [];

  RE_BIB_ENTRY_START.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = RE_BIB_ENTRY_START.exec(raw)) !== null) {
    const type = m[1]!.toLowerCase();
    const openIdx = m.index + m[0].length - 1;
    const group = readBalancedGroup(raw, openIdx, { allowTopLevelQuotes: true });
    if (!group) continue;

    if (type !== 'string' && type !== 'preamble' && type !== 'comment') {
      const commaRel = group.inner.indexOf(',');
      if (commaRel !== -1) {
        for (const f of scanEntryFields(group.inner, group.contentStart, commaRel + 1)) {
          const isPages = f.name === 'pages' || f.name === 'page';
          if (f.delimiter === 'quote') {
            const cleaned = isPages
              ? f.innerValue.replace(/\s*[\u2013\u2014]\s*/g, '--')
              : f.innerValue;
            edits.push({ from: f.valueStart, to: f.valueEnd, replacement: `{${cleaned}}` });
          } else if (f.delimiter === 'brace' && isPages && /[\u2013\u2014]/.test(f.innerValue)) {
            const cleaned = f.innerValue.replace(/\s*[\u2013\u2014]\s*/g, '--');
            edits.push({ from: f.valueStart, to: f.valueEnd, replacement: `{${cleaned}}` });
          }
        }
      }
    }
    RE_BIB_ENTRY_START.lastIndex = group.closeIndex + 1;
  }

  if (edits.length === 0) return raw;
  const chunks: string[] = [];
  let cursor = 0;
  for (const edit of edits) {
    chunks.push(raw.slice(cursor, edit.from), edit.replacement);
    cursor = edit.to;
  }
  chunks.push(raw.slice(cursor));
  return chunks.join('');
}

export function serializeBibDocument(doc: ParsedBibDocument): string {
  const blocks: string[] = [...doc.preambleBlocks.filter((b) => b.trim().length > 0)];
  for (const entry of doc.entries) {
    blocks.push(serializeBibEntry(entry));
  }
  const raw = blocks.length > 0 ? `${blocks.join('\n\n')}\n` : '';
  return raw ? formatBibtexContent(raw) : '';
}

export function formatBibtexContent(raw: string): string {
  if (!raw || !raw.trim()) return raw;
  try {
    const normalized = normalizeBibFieldsForTidy(raw);
    return tidy(normalized, BIBTEX_TIDY_OPTIONS).bibtex;
  } catch (_err) {
    return raw;
  }
}

export function parseBibContent(content: string, sourceFile = ''): BibEntry[] {
  if (!content) return [];
  const { entries: formEntries } = parseBibDocument(content);

  return formEntries
    .filter((e) => Boolean(e.key))
    .map((e) => {
      const f = e.fields;
      const authorStr = f.author;
      const authors = authorStr
        ? authorStr
            .split(/\s+and\s+/i)
            .map((a) => a.replace(/[{}]/g, '').trim())
            .filter(Boolean)
        : undefined;
      const year = f.year ? (f.year.match(/\b(\d{4})\b/)?.[1] ?? f.year) : undefined;
      return {
        key: e.key,
        type: e.type,
        source: 'bib',
        sourceFile,
        raw: serializeBibEntry(e),
        ...(typeof e.rawStart === 'number' ? { rawStart: e.rawStart } : {}),
        ...(typeof e.rawEnd === 'number' ? { rawEnd: e.rawEnd } : {}),
        ...(f.title ? { title: f.title } : {}),
        ...(authorStr ? { author: authorStr, authors } : {}),
        ...(year ? { year } : {}),
        ...(f.journal ? { journal: f.journal } : f.booktitle ? { journal: f.booktitle } : {}),
        ...(f.booktitle ? { booktitle: f.booktitle } : {}),
        ...(f.doi ? { doi: f.doi } : {}),
        ...(f.volume ? { volume: f.volume } : {}),
        ...(f.number || f.issue ? { number: f.number || f.issue } : {}),
        ...(f.pages ? { pages: f.pages } : {}),
        ...(f.publisher ? { publisher: f.publisher } : {}),
        ...(f.url ? { url: f.url } : {}),
        ...(f.abstract ? { abstract: f.abstract.slice(0, 5000) } : {}),
      };
    });
}

export function parseMultipleBibContents(bibFiles: { filename: string; content: string }[]): BibEntry[] {
  const seen = new Set<string>();
  const result: BibEntry[] = [];
  for (const { filename, content } of bibFiles) {
    for (const entry of parseBibContent(content, filename)) {
      if (!seen.has(entry.key)) {
        seen.add(entry.key);
        result.push(entry);
      }
    }
  }
  return result;
}
