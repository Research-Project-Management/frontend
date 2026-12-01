import type { SourceItem } from '../../types/message';

export interface GroupedExcerpt {
  page?: number;
  snippet: string;
}

export type CitationCatalogEntry =
  | {
      kind: 'web';
      number: number;
      key: string;
      title: string;
      url: string;
      origin: string;
      host: string | null;
      authors?: string;
      year?: string | number;
      snippet?: string;
    }
  | {
      kind: 'document';
      number: number;
      key: string;
      label: string;
      pages: number[];
      excerpts: GroupedExcerpt[];
    };

export interface CitationCatalog {
  byIndex: Map<number, SourceItem>;
  displayNumberByIndex: Map<number, number>;
  entries: CitationCatalogEntry[];
  hasWebSources: boolean;
  collapsedSummary: string;
}

export const CITATION_HREF_PREFIX = '#flux-cite-';

const TRAILING_OPEN_TAG_RE = /<[a-zA-Z/][^>]*$/;
const BR_TAG_RE = /<br\s*\/?>/gi;
const INLINE_HTML_RE =
  /<\/?(?:b|i|em|strong|sup|sub|span|p|div|code)\b[^>]*>/gi;
const TABLE_SEP_RE =
  /^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*(?::?-{2,}:?\s*\|?)?\s*$/;
const COL_PLACEHOLDER_RE = /^col\d+$/i;
const HEADING_PREFIX_RE = /^#{1,6}\s+/;
const GLUED_SECTION_PREFIX_RE =
  /^(?:Abstract|Introduction|Background|Objectives?|Methods?|Methodology|Results?|Discussion|Conclusions?)(?::\s*|\s+(?=[A-Z]))/;
const SENTENCE_END_RE = /[.!?](?=\s+[A-Z\u00c0-\u1ef90-9])/g;
const TERMINAL_PUNCT_RE = /[.!?…"”’)\]]$/;
const MULTI_SPACE_RE = /[ \t]{2,}/g;
const SOURCE_PAGE_SUFFIX_RE = /\s*\(p\.\s*(\d+)\)\s*$/i;
const ARXIV_ID_PATH_RE = /^\/(?:abs|pdf)\/([0-9]{4}\.[0-9]{4,5}|[a-z-]+\/[0-9]{7})/i;

const CANONICAL_CITE_GLOBAL_RE =
  /\[{1,2}cite:\s*(\d+(?:\s*,\s*\d+)*)\s*\]{1,2}/gi;
const CANONICAL_CITE_DETECT_RE = /\[{1,2}cite:/i;
const TRAILING_PARTIAL_CITE_RE =
  /(?:\[\[(?:c(?:i(?:t(?:e(?::[\d,\s]*)?)?)?)?)?|\[c(?:i(?:t(?:e(?::[\d,\s]*)?)?)?))$/i;
const LEGACY_BRACKET_CITE_RE = /(?<!\[)\[(\d+)\](?!\()/g;
const PROTECTED_MARKDOWN_RE =
  /(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`[^`\n]+`|\$\$[\s\S]*?\$\$|\$(?!\s)(?:\\.|[^$\n\\])+?(?<!\s)\$|\[[^\]]+\]\([^)]+\))/g;
const CONSECUTIVE_CITE_CHAIN_RE =
  /\[\d+\]\(#flux-cite-\d+\)(?:(?:\s*,\s*|\s*)\[\d+\]\(#flux-cite-\d+\))+/g;
const SINGLE_CITE_LINK_RE = /\[(\d+)\]\(#flux-cite-\1\)/g;

function truncateMiddleOrEnd(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}

export function cleanSourceSnippet(raw: string): string {
  let text = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!text) return '';

  text = text.replace(TRAILING_OPEN_TAG_RE, '');
  text = text.replace(BR_TAG_RE, '; ');
  text = text.replace(INLINE_HTML_RE, '');

  const cleanedLines: string[] = [];
  for (const rawLine of text.split('\n')) {
    const stripped = rawLine.trim();
    if (!stripped || TABLE_SEP_RE.test(stripped)) continue;

    if (
      stripped.includes('|') &&
      (stripped.startsWith('|') || stripped.endsWith('|'))
    ) {
      const cells: string[] = [];
      for (const cell of stripped.split('|')) {
        const normalizedCell = cell.trim().replace(MULTI_SPACE_RE, ' ');
        if (!normalizedCell || COL_PLACEHOLDER_RE.test(normalizedCell)) {
          continue;
        }
        if (cells.length > 0 && cells[cells.length - 1] === normalizedCell) {
          continue;
        }
        cells.push(normalizedCell);
      }
      if (cells.length > 0) {
        cleanedLines.push(cells.join(' · '));
      }
      continue;
    }

    const noHeading = stripped.replace(HEADING_PREFIX_RE, '');
    const normalizedLine = noHeading.replace(MULTI_SPACE_RE, ' ').trim();
    if (normalizedLine) {
      cleanedLines.push(normalizedLine);
    }
  }

  const joined = cleanedLines
    .join('\n')
    .trim()
    .replace(GLUED_SECTION_PREFIX_RE, '')
    .trim();
  if (!joined) return '';

  const lastOpenParen = joined.lastIndexOf('(');
  if (lastOpenParen > joined.lastIndexOf(')')) {
    const tail = joined.slice(lastOpenParen);
    if (tail.length <= 40) {
      const beforeParen = joined
        .slice(0, lastOpenParen)
        .trimEnd()
        .replace(/[.,;:|·]+$/, '');
      if (beforeParen) {
        return `${beforeParen}…`;
      }
    }
  }

  // Recover prose excerpts that were hard-sliced mid-word/mid-sentence (e.g. 280-char DB slices).
  if (
    raw.length >= 240 &&
    !TERMINAL_PUNCT_RE.test(joined) &&
    !joined.includes(' · ')
  ) {
    let lastSentenceEnd = -1;
    SENTENCE_END_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = SENTENCE_END_RE.exec(joined)) !== null) {
      lastSentenceEnd = m.index + m[0].length;
    }
    if (lastSentenceEnd >= Math.floor(joined.length * 0.5)) {
      return joined.slice(0, lastSentenceEnd).trim();
    }

    const lastSpace = Math.max(joined.lastIndexOf(' '), joined.lastIndexOf('\n'));
    if (lastSpace >= Math.floor(joined.length * 0.5)) {
      const wordSafe = joined
        .slice(0, lastSpace)
        .trimEnd()
        .replace(/[.,;:|·(]+$/, '');
      if (wordSafe) {
        return `${wordSafe}…`;
      }
    }
  }

  return joined;
}

export function extractSourceDocumentLabel(source: SourceItem): string {
  const rawTitle = (source.title || '').trim();
  if (rawTitle) return rawTitle;
  const rawSource = (source.source || '')
    .trim()
    .replace(SOURCE_PAGE_SUFFIX_RE, '')
    .trim();
  return rawSource || source.url?.trim() || 'Source';
}

export function extractSourcePage(source: SourceItem): number | undefined {
  if (typeof source.page === 'number' && Number.isFinite(source.page)) {
    return source.page;
  }
  const rawSource = (source.source || '').trim();
  if (!rawSource) return undefined;
  const match = rawSource.match(SOURCE_PAGE_SUFFIX_RE);
  return match ? Number(match[1]) : undefined;
}

function safeParseUrl(raw?: string): URL | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed);
  } catch (_err) {
    // Malformed or relative URL strings fall back to document label handling.
    return null;
  }
}

export function extractSourceHostname(url?: string): string | null {
  const parsed = safeParseUrl(url);
  if (!parsed) return null;
  const host = parsed.hostname.replace(/^www\./i, '');
  return host || null;
}

function safeDecodeUri(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch (_err) {
    // Preserve raw path when percent-encoding is malformed.
    return raw;
  }
}

export function formatSourceOrigin(source: SourceItem): string {
  const parsed = safeParseUrl(source.url);
  if (parsed) {
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    if (host === 'doi.org' || host === 'dx.doi.org') {
      const doiPath = safeDecodeUri(
        parsed.pathname.replace(/^\/+/, ''),
      ).trim();
      if (doiPath) {
        return truncateMiddleOrEnd(doiPath, 26);
      }
    }
    if (host === 'arxiv.org' || host === 'export.arxiv.org') {
      const arxivMatch = parsed.pathname.match(ARXIV_ID_PATH_RE);
      if (arxivMatch?.[1]) {
        return `arXiv:${arxivMatch[1]}`;
      }
    }
    if (host) {
      return truncateMiddleOrEnd(host, 24);
    }
  }
  return truncateMiddleOrEnd(extractSourceDocumentLabel(source), 26);
}

export function parseCitationHref(href?: string): number | null {
  if (!href || !href.startsWith(CITATION_HREF_PREFIX)) return null;
  const suffix = href.slice(CITATION_HREF_PREFIX.length);
  if (!/^\d+$/.test(suffix)) return null;
  const parsed = Number(suffix);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function getDistinctDocKey(source: SourceItem): string {
  const url = source.url?.trim();
  if (url) {
    const parsed = safeParseUrl(url);
    return parsed
      ? `${parsed.origin}${parsed.pathname}`.toLowerCase()
      : url.toLowerCase();
  }
  return extractSourceDocumentLabel(source).toLowerCase();
}

export function buildCitationCatalog(
  sources?: readonly SourceItem[],
): CitationCatalog {
  const byIndex = new Map<number, SourceItem>();
  const displayNumberByIndex = new Map<number, number>();
  if (!sources || sources.length === 0) {
    return {
      byIndex,
      displayNumberByIndex,
      entries: [],
      hasWebSources: false,
      collapsedSummary: '',
    };
  }

  const hasExplicitIndex = sources.some(
    (s) =>
      typeof s.index === 'number' && Number.isInteger(s.index) && s.index > 0,
  );

  sources.forEach((s, idx) => {
    if (hasExplicitIndex) {
      if (
        typeof s.index === 'number' &&
        Number.isInteger(s.index) &&
        s.index > 0 &&
        !byIndex.has(s.index)
      ) {
        byIndex.set(s.index, s);
      }
    } else {
      byIndex.set(idx + 1, s);
    }
  });

  type MutableDocGroup = {
    kind: 'document';
    number: number;
    key: string;
    label: string;
    pageSet: Set<number>;
    excerptSeen: Set<string>;
    excerpts: GroupedExcerpt[];
  };
  type MutableEntry =
    | Extract<CitationCatalogEntry, { kind: 'web' }>
    | MutableDocGroup;

  const entryByDocKey = new Map<string, MutableEntry>();
  const orderedMutable: MutableEntry[] = [];
  let hasWebSources = false;

  const registerSource = (s: SourceItem): number | undefined => {
    const url = s.url?.trim();
    if (!url && !s.source && !s.title) return undefined;

    const docKey = getDistinctDocKey(s);
    let entry = entryByDocKey.get(docKey);

    if (url) {
      hasWebSources = true;
      if (!entry) {
        const created: Extract<CitationCatalogEntry, { kind: 'web' }> = {
          kind: 'web',
          number: orderedMutable.length + 1,
          key: docKey,
          title: (s.title || '').trim() || url,
          url,
          origin: formatSourceOrigin(s),
          host: extractSourceHostname(url),
          authors: s.authors,
          year: s.year,
          snippet: s.snippet,
        };
        entryByDocKey.set(docKey, created);
        orderedMutable.push(created);
        entry = created;
      }
      return entry.number;
    }

    const label = extractSourceDocumentLabel(s);
    if (!entry) {
      const created: MutableDocGroup = {
        kind: 'document',
        number: orderedMutable.length + 1,
        key: docKey,
        label,
        pageSet: new Set<number>(),
        excerptSeen: new Set<string>(),
        excerpts: [],
      };
      entryByDocKey.set(docKey, created);
      orderedMutable.push(created);
      entry = created;
    }

    if (entry.kind === 'document') {
      const page = extractSourcePage(s);
      if (page !== undefined) {
        entry.pageSet.add(page);
      }
      const cleanedSnippet = s.snippet ? cleanSourceSnippet(s.snippet) : '';
      if (cleanedSnippet) {
        const dedupeKey = `${page ?? ''}::${cleanedSnippet}`;
        if (!entry.excerptSeen.has(dedupeKey)) {
          entry.excerptSeen.add(dedupeKey);
          entry.excerpts.push({ page, snippet: cleanedSnippet });
        }
      }
    }
    return entry.number;
  };

  for (const [rawIdx, src] of byIndex.entries()) {
    const num = registerSource(src);
    if (num !== undefined) {
      displayNumberByIndex.set(rawIdx, num);
    }
  }
  for (const src of sources) {
    registerSource(src);
  }

  const entries: CitationCatalogEntry[] = orderedMutable.map((item) => {
    if (item.kind === 'web') return item;
    const pages = Array.from(item.pageSet).sort((a, b) => a - b);
    const excerpts = [...item.excerpts].sort((a, b) => {
      if (a.page !== undefined && b.page !== undefined) return a.page - b.page;
      if (a.page !== undefined) return -1;
      if (b.page !== undefined) return 1;
      return 0;
    });
    return {
      kind: 'document',
      number: item.number,
      key: item.key,
      label: item.label,
      pages,
      excerpts,
    };
  });

  const hosts: string[] = [];
  const seenHosts = new Set<string>();
  for (const entry of entries) {
    if (entry.kind === 'web' && entry.host && !seenHosts.has(entry.host)) {
      seenHosts.add(entry.host);
      hosts.push(entry.host);
      if (hosts.length >= 3) break;
    }
  }
  const collapsedSummary =
    hosts.length > 0
      ? hosts.join(', ')
      : entries.length === 1 && entries[0].kind === 'document'
        ? entries[0].label
        : '';

  return {
    byIndex,
    displayNumberByIndex,
    entries,
    hasWebSources,
    collapsedSummary,
  };
}

export function preprocessCitationMarkdown(
  text: string,
  opts: { byIndex: ReadonlyMap<number, SourceItem>; isStreaming: boolean },
): string {
  if (!text) return text;

  const hasCanonical = CANONICAL_CITE_DETECT_RE.test(text);
  const canUseLegacy = !hasCanonical && opts.byIndex.size > 0;
  if (!hasCanonical && !canUseLegacy && !opts.isStreaming) {
    return text;
  }

  const transformProseSegment = (
    segment: string,
    isLastSegment: boolean,
  ): string => {
    let working = segment;
    if (opts.isStreaming && isLastSegment) {
      working = working.replace(TRAILING_PARTIAL_CITE_RE, '');
    }

    let droppedOrphan = false;
    if (hasCanonical) {
      working = working.replace(
        CANONICAL_CITE_GLOBAL_RE,
        (_full, rawNums: string) => {
          const kept: number[] = [];
          const seen = new Set<number>();
          for (const part of rawNums.split(',')) {
            const n = Number.parseInt(part.trim(), 10);
            if (!Number.isInteger(n) || n <= 0 || seen.has(n)) continue;
            seen.add(n);
            if (opts.isStreaming || opts.byIndex.has(n)) {
              kept.push(n);
            }
          }
          if (kept.length === 0) {
            droppedOrphan = true;
            return '';
          }
          return kept
            .map((n) => `[${n}](${CITATION_HREF_PREFIX}${n})`)
            .join(' ');
        },
      );
    } else if (canUseLegacy) {
      working = working.replace(
        LEGACY_BRACKET_CITE_RE,
        (full, rawNum: string) => {
          const n = Number.parseInt(rawNum, 10);
          return opts.byIndex.has(n)
            ? `[${n}](${CITATION_HREF_PREFIX}${n})`
            : full;
        },
      );
    }

    working = working.replace(CONSECUTIVE_CITE_CHAIN_RE, (chain) => {
      const seenTargets = new Set<string>();
      const keptParts: string[] = [];
      let chainCursor = 0;
      let linkMatch: RegExpExecArray | null;
      SINGLE_CITE_LINK_RE.lastIndex = 0;
      while ((linkMatch = SINGLE_CITE_LINK_RE.exec(chain)) !== null) {
        const sep = chain.slice(chainCursor, linkMatch.index);
        chainCursor = linkMatch.index + linkMatch[0].length;
        const num = Number.parseInt(linkMatch[1], 10);
        const src = opts.byIndex.get(num);
        const dedupeKey = src
          ? `doc:${getDistinctDocKey(src)}::p:${extractSourcePage(src) ?? ''}`
          : `idx:${num}`;
        if (seenTargets.has(dedupeKey)) {
          continue;
        }
        seenTargets.add(dedupeKey);
        if (keptParts.length > 0) {
          keptParts.push(sep.includes(',') ? ', ' : sep);
        }
        keptParts.push(linkMatch[0]);
      }
      return keptParts.join('');
    });

    working = working.replace(
      /(\[\d+\]\(#flux-cite-\d+\))[ \t]+([.,;:!?])/g,
      '$1$2',
    );
    if (droppedOrphan) {
      working = working
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/[ \t]+([.,;:!?])/g, '$1');
    }
    return working;
  };

  const chunks: Array<{ protected: boolean; value: string }> = [];
  let cursor = 0;
  PROTECTED_MARKDOWN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = PROTECTED_MARKDOWN_RE.exec(text)) !== null) {
    if (match.index > cursor) {
      chunks.push({
        protected: false,
        value: text.slice(cursor, match.index),
      });
    }
    chunks.push({ protected: true, value: match[0] });
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) {
    chunks.push({ protected: false, value: text.slice(cursor) });
  }

  return chunks
    .map((chunk, idx) =>
      chunk.protected
        ? chunk.value
        : transformProseSegment(chunk.value, idx === chunks.length - 1),
    )
    .join('');
}
