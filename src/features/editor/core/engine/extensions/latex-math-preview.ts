/**
 * latex-math-preview.ts
 *
 * CodeMirror 6 KaTeX Math Hover Preview (Block 4: Engines Layer).
 * Location: `features/editor/engines/extensions/latex-math-preview.ts`
 *
 * Inspects hovered text for LaTeX math delimiters ($...$, $$...$$, \begin{equation}...)
 * and renders high-fidelity KaTeX rendered math directly inside a popover tooltip.
 */

import { hoverTooltip, type Tooltip } from '@codemirror/view';
import katex from 'katex';

interface MathMatchResult {
  type: 'inline' | 'display' | 'bracket' | 'environment';
  formula: string;
  from: number;
  to: number;
}

const DISPLAY_DOLLAR_PREVIEW_REGEX = /\$\$([\s\S]*?)\$\$/g;
const BRACKET_PREVIEW_REGEX = /\\\[([\s\S]*?)\\\]/g;
const SINGLE_DOLLAR_PREVIEW_REGEX = /\$([^$]+)\$/g;
const CLOSED_ENV_PREVIEW_REGEX = /\\begin\{(equation\*?|align\*?|gather\*?|matrix|pmatrix|bmatrix)\}([\s\S]*?)\\end\{\1\}/g;
const OPEN_ENV_PREVIEW_REGEX = /\\begin\{(equation\*?|align\*?|gather\*?|matrix|pmatrix|bmatrix)\}/g;

function matchMathAtColumn(
  lineText: string,
  col: number,
  regex: RegExp,
  type: MathMatchResult['type'],
  useFullMatch = false,
): MathMatchResult | null {
  regex.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(lineText)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    if (col >= start && col <= end) {
      return {
        type,
        formula: useFullMatch ? match[0] : match[1]!.trim(),
        from: start,
        to: end,
      };
    }
  }
  return null;
}

function detectMathAtPosition(lineText: string, col: number): MathMatchResult | null {
  const hasDollar = lineText.indexOf('$') !== -1;
  const hasBackslash = lineText.indexOf('\\') !== -1;
  if (!hasDollar && !hasBackslash) return null;

  if (hasDollar) {
    const displayHit = matchMathAtColumn(lineText, col, DISPLAY_DOLLAR_PREVIEW_REGEX, 'display');
    if (displayHit) return displayHit;
  }

  if (hasBackslash) {
    const bracketHit = matchMathAtColumn(lineText, col, BRACKET_PREVIEW_REGEX, 'bracket');
    if (bracketHit) return bracketHit;
  }

  if (hasDollar) {
    const inlineHit = matchMathAtColumn(lineText, col, SINGLE_DOLLAR_PREVIEW_REGEX, 'inline');
    if (inlineHit) return inlineHit;
  }

  if (hasBackslash && lineText.indexOf('\\begin{') !== -1) {
    return (
      matchMathAtColumn(lineText, col, CLOSED_ENV_PREVIEW_REGEX, 'environment', true) ??
      matchMathAtColumn(lineText, col, OPEN_ENV_PREVIEW_REGEX, 'environment', true)
    );
  }

  return null;
}

export const latexMathHoverTooltip = hoverTooltip((view, pos): Tooltip | null => {
  const doc = view.state.doc;
  const line = doc.lineAt(pos);
  if (line.length > 4000) return null;
  const col = pos - line.from;
  const match = detectMathAtPosition(line.text, col);

  if (match) {
    return renderMathTooltip(
      line.from + match.from,
      line.from + match.to,
      match.formula,
      match.type !== 'inline'
    );
  }

  // Multiline environment fallback (single-pass backward scan instead of 11x nested scans)
  const MATH_ENV_RE =
    /\\(begin|end)\{(equation\*?|align\*?|gather\*?|multline\*?|matrix|pmatrix|bmatrix)\}/g;
  const maxScan = 35;
  const startLine = Math.max(1, line.number - maxScan);
  const endLine = Math.min(doc.lines, line.number + maxScan);

  let matchedEnv: string | null = null;
  let beginPos = -1;
  const closedEnvs = new Set<string>();

  for (let l = line.number; l >= startLine && matchedEnv === null; l--) {
    const lineObj = doc.line(l);
    const text = lineObj.text;
    if (!text.includes('\\begin{') && !text.includes('\\end{')) continue;
    MATH_ENV_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = MATH_ENV_RE.exec(text)) !== null) {
      const kind = m[1];
      const env = m[2]!;
      if (kind === 'end' && l < line.number) {
        closedEnvs.add(env);
      } else if (kind === 'begin' && !closedEnvs.has(env)) {
        matchedEnv = env;
        beginPos = lineObj.from + m.index;
        break;
      }
    }
  }

  if (matchedEnv !== null && beginPos !== -1) {
    const beginTag = `\\begin{${matchedEnv}}`;
    const endTag = `\\end{${matchedEnv}}`;
    let endPos = -1;
    for (let l = line.number; l <= endLine; l++) {
      const lineObj = doc.line(l);
      const text = lineObj.text;
      const idx = text.indexOf(endTag);
      if (idx !== -1) {
        endPos = lineObj.from + idx + endTag.length;
        break;
      }
      if (l > line.number && text.includes(beginTag)) break;
    }

    if (endPos !== -1 && pos >= beginPos && pos <= endPos) {
      const formula = doc.sliceString(beginPos, endPos);
      return renderMathTooltip(beginPos, endPos, formula, true);
    }
  }

  return null;
});

function renderMathTooltip(
  from: number,
  to: number,
  mathSource: string,
  displayMode: boolean
): Tooltip {
  return {
    pos: from,
    end: to,
    above: true,
    create() {
      const dom = document.createElement('div');
      dom.className =
        'cm-math-preview-tooltip px-4 py-2.5 bg-popover text-popover-foreground border border-border rounded-md shadow-overlay text-sm max-w-xl overflow-x-auto overflow-y-hidden select-none [&_.katex-display]:my-0 [&_.katex-display>.katex]:whitespace-nowrap [&_.katex-display_.tag]:static [&_.katex-display_.tag]:ml-4 [&::-webkit-scrollbar]:h-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border';

      try {
        katex.render(mathSource, dom, {
          displayMode,
          throwOnError: false,
          trust: false,
          maxExpand: 1000,
          maxSize: 100,
        });
      } catch (_err) {
        dom.textContent = mathSource;
      }

      return { dom };
    },
  };
}
