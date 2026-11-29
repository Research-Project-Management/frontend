/**
 * latex-folding.ts
 *
 * CodeMirror 6 LaTeX & BibTeX Code Folding Pipeline (Engines Layer).
 *
 * Evaluates foldable constructs in priority order:
 * 1. Overleaf `% { ... % }` explicit comment fold regions
 * 2. LaTeX Preamble (`\documentclass` -> line before `\begin{document}`)
 * 3. BibTeX `@entry{...}` / `@entry(...)` blocks
 * 4. Display Math `\[ ... \]`
 * 5. `\begin{env} ... \end{env}` environments
 * 6. `\part` .. `\subparagraph` hierarchy
 * 7. Multi-line `{ ... }` brace groups
 */

import { foldService } from '@codemirror/language';
import type { EditorState, Extension, Line } from '@codemirror/state';
import { stripUnescapedLatexComment } from './latex-extension-utils';

interface FoldRange {
  readonly from: number;
  readonly to: number;
}

type FoldDecision = FoldRange | 'stop' | null;

interface FoldContext {
  readonly state: EditorState;
  readonly line: Line;
  readonly rawTrimmed: string;
  readonly cleanTrimmed: string;
  readonly maxScanLine: number;
}

type FoldRule = (ctx: FoldContext) => FoldDecision;

const MAX_FOLD_SCAN_LINES = 2500;

const SECTION_WEIGHTS: Readonly<Record<string, number>> = {
  part: 0,
  chapter: 1,
  section: 2,
  subsection: 3,
  subsubsection: 4,
  paragraph: 5,
  subparagraph: 6,
};

const COMMENT_FOLD_OPEN_REGEX = /^%\s*\{/;
const COMMENT_FOLD_CLOSE_REGEX = /^%\s*\}/;
const DOC_CLASS_REGEX = /^\\documentclass(?:\[[^\]]*\])?\{/;
const BIBTEX_ENTRY_REGEX = /^@[a-zA-Z]+\s*([{(])/;
const BEGIN_ENV_REGEX = /\\begin\{([a-zA-Z*]+)\}/;
const SECTION_REGEX =
  /^\\(part|chapter|section|subsection|subsubsection|paragraph|subparagraph)\*?(?:\[[^\]]*\])?\{/;

function countDelimiterDelta(line: string, openCh: string, closeCh: string): number {
  let delta = 0;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '\\') {
      i++;
      continue;
    }
    if (ch === '%') break;
    if (ch === openCh) delta++;
    else if (ch === closeCh) delta--;
  }
  return delta;
}

function scanBalancedDelimiters(
  ctx: FoldContext,
  openCh: string,
  closeCh: string,
): FoldRange | null {
  let depth = countDelimiterDelta(ctx.line.text, openCh, closeCh);
  if (depth <= 0) return null;

  for (let l = ctx.line.number + 1; l <= ctx.maxScanLine; l++) {
    const nextLine = ctx.state.doc.line(l);
    depth += countDelimiterDelta(nextLine.text, openCh, closeCh);
    if (depth <= 0 && nextLine.to > ctx.line.to) {
      return { from: ctx.line.to, to: nextLine.to };
    }
  }
  return null;
}

function matchCommentBlock(ctx: FoldContext): FoldDecision {
  if (!COMMENT_FOLD_OPEN_REGEX.test(ctx.rawTrimmed)) return null;
  let depth = 1;
  for (let l = ctx.line.number + 1; l <= ctx.maxScanLine; l++) {
    const nextLine = ctx.state.doc.line(l);
    const trimmed = nextLine.text.trim();
    if (COMMENT_FOLD_OPEN_REGEX.test(trimmed)) {
      depth++;
    } else if (COMMENT_FOLD_CLOSE_REGEX.test(trimmed)) {
      depth--;
      if (depth === 0 && nextLine.to > ctx.line.to) {
        return { from: ctx.line.to, to: nextLine.to };
      }
    }
  }
  return 'stop';
}

function matchPreamble(ctx: FoldContext): FoldDecision {
  if (!DOC_CLASS_REGEX.test(ctx.cleanTrimmed)) return null;
  for (let l = ctx.line.number + 1; l <= ctx.maxScanLine; l++) {
    const nextText = stripUnescapedLatexComment(ctx.state.doc.line(l).text).trim();
    if (nextText.startsWith('\\begin{document}')) {
      if (l - 1 > ctx.line.number) {
        const endLine = ctx.state.doc.line(l - 1);
        if (endLine.to > ctx.line.to) {
          return { from: ctx.line.to, to: endLine.to };
        }
      }
      return 'stop';
    }
  }
  return 'stop';
}

function matchBibtexEntry(ctx: FoldContext): FoldDecision {
  const match = BIBTEX_ENTRY_REGEX.exec(ctx.cleanTrimmed);
  if (!match) return null;
  const openCh = match[1];
  const closeCh = openCh === '(' ? ')' : '}';
  return scanBalancedDelimiters(ctx, openCh, closeCh) ?? 'stop';
}

function matchDisplayMath(ctx: FoldContext): FoldDecision {
  if (!ctx.cleanTrimmed.startsWith('\\[')) return null;
  if (ctx.cleanTrimmed.includes('\\]')) return 'stop';
  for (let l = ctx.line.number + 1; l <= ctx.maxScanLine; l++) {
    const nextLine = ctx.state.doc.line(l);
    if (stripUnescapedLatexComment(nextLine.text).includes('\\]') && nextLine.to > ctx.line.to) {
      return { from: ctx.line.to, to: nextLine.to };
    }
  }
  return 'stop';
}

function advanceEnvDepthOnLine(
  lineText: string,
  beginPattern: string,
  endPattern: string,
  initialDepth: number,
): { depth: number; closedMidScan: boolean } {
  let depth = initialDepth;
  let idx = 0;
  while (idx < lineText.length) {
    const nb = lineText.indexOf(beginPattern, idx);
    const ne = lineText.indexOf(endPattern, idx);
    if (nb !== -1 && (ne === -1 || nb < ne)) {
      depth++;
      idx = nb + beginPattern.length;
    } else if (ne !== -1) {
      depth--;
      idx = ne + endPattern.length;
      if (depth === 0) return { depth: 0, closedMidScan: true };
    } else {
      break;
    }
  }
  return { depth, closedMidScan: false };
}

function matchEnvironment(ctx: FoldContext): FoldDecision {
  const envMatch = BEGIN_ENV_REGEX.exec(ctx.cleanTrimmed);
  if (!envMatch) return null;

  const envName = envMatch[1];
  const beginPattern = `\\begin{${envName}}`;
  const endPattern = `\\end{${envName}}`;
  const firstPass = advanceEnvDepthOnLine(ctx.cleanTrimmed, beginPattern, endPattern, 0);
  if (firstPass.depth <= 0) return null;

  let depth = firstPass.depth;
  for (let l = ctx.line.number + 1; l <= ctx.maxScanLine; l++) {
    const nextLine = ctx.state.doc.line(l);
    const step = advanceEnvDepthOnLine(
      stripUnescapedLatexComment(nextLine.text),
      beginPattern,
      endPattern,
      depth,
    );
    depth = step.depth;
    if (step.closedMidScan && nextLine.to > ctx.line.to) {
      return { from: ctx.line.to, to: nextLine.to };
    }
  }
  return 'stop';
}

function matchSectionHierarchy(ctx: FoldContext): FoldDecision {
  const secMatch = SECTION_REGEX.exec(ctx.cleanTrimmed);
  if (!secMatch) return null;

  const curWeight = SECTION_WEIGHTS[secMatch[1]] ?? 99;
  let foldEndLine = ctx.maxScanLine;

  for (let l = ctx.line.number + 1; l <= ctx.maxScanLine; l++) {
    const nextTrimmed = stripUnescapedLatexComment(ctx.state.doc.line(l).text).trim();
    if (nextTrimmed.startsWith('\\end{document}')) {
      foldEndLine = l - 1;
      break;
    }
    const nextSec = SECTION_REGEX.exec(nextTrimmed);
    if (nextSec && (SECTION_WEIGHTS[nextSec[1]] ?? 99) <= curWeight) {
      foldEndLine = l - 1;
      break;
    }
  }

  if (foldEndLine > ctx.line.number) {
    const targetLine = ctx.state.doc.line(foldEndLine);
    if (targetLine.to > ctx.line.to) {
      return { from: ctx.line.to, to: targetLine.to };
    }
  }
  return 'stop';
}

function matchBraceGroup(ctx: FoldContext): FoldDecision {
  if (!ctx.cleanTrimmed) return null;
  return scanBalancedDelimiters(ctx, '{', '}');
}

const LATEX_FOLD_RULES: readonly FoldRule[] = [
  matchCommentBlock,
  matchPreamble,
  matchBibtexEntry,
  matchDisplayMath,
  matchEnvironment,
  matchSectionHierarchy,
  matchBraceGroup,
];

function resolveLatexFoldRange(state: EditorState, lineStart: number): FoldRange | null {
  const line = state.doc.lineAt(lineStart);
  const rawTrimmed = line.text.trim();
  if (!rawTrimmed) return null;

  const ctx: FoldContext = {
    state,
    line,
    rawTrimmed,
    cleanTrimmed: stripUnescapedLatexComment(line.text).trim(),
    maxScanLine: Math.min(state.doc.lines, line.number + MAX_FOLD_SCAN_LINES),
  };

  for (const rule of LATEX_FOLD_RULES) {
    const decision = rule(ctx);
    if (decision === 'stop') return null;
    if (decision !== null) return decision;
  }
  return null;
}

export function createLatexFoldExtension(): Extension {
  return [foldService.of(resolveLatexFoldRange)];
}
