/**
 * subsystems/spelling/model/word-extractor.ts
 *
 * O(N) LaTeX/BibTeX natural-language word extractor backed by the single-pass
 * `scanLatexRegions` lexer kernel and `scanBibNonProseRanges`.
 * Replaces non-prose spans with equal-length spaces so every token's [from, to)
 * offset remains 1:1 identical to the original source.
 */

import { scanBibNonProseRanges } from '@/features/editor/domain/latex/bib-parser';
import {
  isEscapedAt,
  maskLatexRegionsPreservingLayout,
  scanLatexRegions,
  type LatexLexMode,
} from '@/features/editor/domain/latex/latex-scanner';

export interface ExtractedWord {
  word: string;
  from: number;
  to: number;
}

type MaskStage = (source: string) => string;

const NON_PROSE_MODES: ReadonlySet<LatexLexMode> = new Set(['comment', 'verbatim', 'math']);

const maskSpaces = (match: string): string => ' '.repeat(match.length);

const RE_BEGIN_DOCUMENT = /\\begin\{document\}/;
const RE_TECHNICAL_MACROS =
  /\\(?:(?:begin|end)\*?\{[^}]*\}(?:\[[^\]]*\])?(?:\{[^}]*\})?|(?:[a-zA-Z]*cite[a-zA-Z]*|ref|eqref|pageref|autoref|nameref|cref|Cref|label|usepackage|documentclass|input|include|subfile|includegraphics|bibliography|bibliographystyle|addbibresource|url|href|hypersetup|geometry|setlength|textcolor|newtheorem)\*?(?:\[[^\]]*\])*\{[^}]*\})/g;
const RE_URLS = /https?:\/\/[^\s{}]+/g;
const RE_BARE_DOMAINS = /\b[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+(?::\d+)?(?:\/[^\s{}[\]]*)?/g;
const RE_EMAILS = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const RE_KEY_VALUE_OPTIONS = /\b[A-Za-z][A-Za-z0-9_-]*\s*=\s*[^\s,}\]]+/g;
const RE_COMMANDS = /\\[a-zA-Z@]+\*?/g;
const RE_WORD = /[\p{L}]+(?:['’][\p{L}]+)*/gu;

const maskPreamble: MaskStage = (source) => {
  const match = RE_BEGIN_DOCUMENT.exec(source);
  if (!match) return source;
  const endOfPreamble = match.index + match[0].length;
  const preamble = source.slice(0, endOfPreamble);
  return preamble.replace(/[^\n]/g, ' ') + source.slice(endOfPreamble);
};

/**
 * Single chronological pass masking `comment`, `verbatim` (`\verb|100%|`, `lstlisting`, `minted`),
 * and `math` regions simultaneously so `%` inside verbatim never eats closing delimiters.
 */
const maskLexedNonProseRegions: MaskStage = (source) => {
  const regions = scanLatexRegions(source);
  const masked = maskLatexRegionsPreservingLayout(source, NON_PROSE_MODES, regions);
  if (!masked.includes('\\$') && !masked.includes('\\%')) {
    return masked;
  }

  const chunks: string[] = [];
  let cursor = 0;
  for (let i = 1; i < masked.length; i++) {
    const code = masked.charCodeAt(i);
    if ((code === 36 /* '$' */ || code === 37 /* '%' */) && isEscapedAt(masked, i) && i - 1 >= cursor) {
      chunks.push(masked.slice(cursor, i - 1), '  ');
      cursor = i + 1;
    }
  }
  if (cursor === 0) return masked;
  chunks.push(masked.slice(cursor));
  return chunks.join('');
};

const maskTechnicalMacros: MaskStage = (source) =>
  source.includes('\\') ? source.replace(RE_TECHNICAL_MACROS, maskSpaces) : source;

const maskBibtexMetadata: MaskStage = (source) => {
  if (!source.includes('@')) return source;
  const ranges = scanBibNonProseRanges(source);
  if (ranges.length === 0) return source;

  const chunks: string[] = [];
  let cursor = 0;
  for (const r of ranges) {
    if (r.from < cursor || r.to <= r.from) continue;
    const span = source.slice(r.from, r.to);
    chunks.push(
      source.slice(cursor, r.from),
      span.includes('\n') ? span.replace(/[^\n]/g, ' ') : ' '.repeat(span.length),
    );
    cursor = r.to;
  }
  if (cursor === 0) return source;
  chunks.push(source.slice(cursor));
  return chunks.join('');
};

const maskUrlsEmailsAndCommands: MaskStage = (source) => {
  let next = source;
  if (next.includes('http')) next = next.replace(RE_URLS, maskSpaces);
  if (next.includes('@')) next = next.replace(RE_EMAILS, maskSpaces);
  if (next.includes('.')) next = next.replace(RE_BARE_DOMAINS, maskSpaces);
  if (next.includes('=')) next = next.replace(RE_KEY_VALUE_OPTIONS, maskSpaces);
  if (next.includes('\\')) next = next.replace(RE_COMMANDS, maskSpaces);
  return next;
};

const MASK_PIPELINE: readonly MaskStage[] = [
  maskPreamble,
  maskLexedNonProseRegions,
  maskTechnicalMacros,
  maskBibtexMetadata,
  maskUrlsEmailsAndCommands,
];

export function extractLatexWords(text: string): ExtractedWord[] {
  if (!text) return [];

  let masked = text;
  for (const stage of MASK_PIPELINE) {
    masked = stage(masked);
  }

  const results: ExtractedWord[] = [];
  RE_WORD.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = RE_WORD.exec(masked)) !== null) {
    const word = match[0];
    if (word.length < 2) continue;
    results.push({
      word,
      from: match.index,
      to: match.index + word.length,
    });
  }

  return results;
}
