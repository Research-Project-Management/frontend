/**
 * ai-error-assist.ts
 *
 * Declarative GoF Strategy Registry (`readonly LatexErrorStrategy[]`) for
 * deterministic offline LaTeX compiler error analysis and preamble-safe fixes.
 */

import { LineOffsetsIndex } from '@/features/editor/domain/document/anchor-resolution';
import {
  computePreambleInsertion,
  type PreambleInsertionPatch,
} from '@/features/editor/domain/latex/latex-preamble-patch';
import { isEscapedAt } from '@/features/editor/domain/latex/latex-scanner';

export interface AiErrorFixParams {
  errorMessage: string;
  errorLine?: number;
  errorFile?: string;
  detail?: string;
  surroundingCode?: string;
  windowStartLine?: number;
  fullCode?: string;
  pageId?: string;
  spaceId?: string;
}

export interface AiErrorFixResult {
  explanation: string;
  originalSnippet: string;
  fixedSnippet: string;
  startLine: number;
  endLine: number;
  confidence: 'high' | 'medium' | 'low';
  isOfflineFallback?: boolean;
  patchKind?: 'replace' | 'insert_preamble';
  insertAfterDocumentclass?: boolean;
  preamblePatch?: PreambleInsertionPatch;
}

export interface LatexErrorContext {
  readonly errorMessage: string;
  readonly detail: string;
  readonly lineNum: number;
  readonly currentLineText: string;
  readonly fullCode: string;
  readonly surroundingCode: string;
  readonly windowStartLine: number;
}

export interface LatexErrorStrategy {
  readonly id: string;
  matches(ctx: LatexErrorContext): boolean;
  resolve(ctx: LatexErrorContext): AiErrorFixResult | null;
}

const VIETNAMESE_UNICODE_RE =
  /[àáảãạăắằẳẵặâấầẩẫậđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵ]/i;

const MISSING_PACKAGE_BY_COMMAND: Readonly<Record<string, string>> = {
  includegraphics: 'graphicx',
  textcolor: 'xcolor',
  color: 'xcolor',
  colorbox: 'xcolor',
  toprule: 'booktabs',
  midrule: 'booktabs',
  bottomrule: 'booktabs',
  cmidrule: 'booktabs',
  multirow: 'multirow',
  mathbb: 'amssymb, amsmath',
  mathcal: 'amsmath',
  mathfrak: 'amssymb',
  text: 'amsmath',
  align: 'amsmath',
  dfrac: 'amsmath',
  tfrac: 'amsmath',
  boldsymbol: 'amsmath',
  url: 'hyperref',
  href: 'hyperref',
  SI: 'siunitx',
  si: 'siunitx',
  num: 'siunitx',
  tikz: 'tikz',
  lstinputlisting: 'listings',
  lstlisting: 'listings',
  FloatBarrier: 'placeins',
  subfloat: 'subfig',
  subfigure: 'subcaption',
  captionof: 'caption',
  rotatebox: 'graphicx',
  scalebox: 'graphicx',
};

function buildPreamblePackageFixResult(
  ctx: LatexErrorContext,
  packageSnippet: string,
  explanation: string,
  confidence: 'high' | 'medium' = 'high',
): AiErrorFixResult {
  const docSource = ctx.fullCode || ctx.surroundingCode;
  const computed = docSource ? computePreambleInsertion(docSource, packageSnippet) : null;
  let insertLine = 1;
  if (computed && docSource) {
    insertLine = new LineOffsetsIndex(docSource).lineNumberAt(computed.from);
  }
  return {
    explanation,
    originalSnippet: '',
    fixedSnippet: packageSnippet,
    startLine: insertLine,
    endLine: insertLine,
    confidence,
    isOfflineFallback: true,
    patchKind: 'insert_preamble',
    insertAfterDocumentclass: true,
    ...(computed ? { preamblePatch: computed } : {}),
  };
}

function findUnescapedChar(line: string, target: string): boolean {
  for (let i = 0; i < line.length; i++) {
    if (line[i] === target && !isEscapedAt(line, i)) return true;
  }
  return false;
}

function hasPrecedingDigit(line: string, index: number): boolean {
  let k = index - 1;
  while (k >= 0 && /\s/.test(line[k]!)) k--;
  return k >= 0 && line[k]! >= '0' && line[k]! <= '9';
}

function escapeLineAmpersandsAndProsePercent(line: string): string {
  let out = '';
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '&' && !isEscapedAt(line, i)) {
      out += '\\&';
    } else if (ch === '%' && !isEscapedAt(line, i) && hasPrecedingDigit(line, i)) {
      out += '\\%';
    } else {
      out += ch;
    }
  }
  return out;
}

const environmentMismatchStrategy: LatexErrorStrategy = {
  id: 'environment-mismatch',
  matches: (ctx) => /\\begin\{[^}]+\} ended by \\end\{[^}]+\}/i.test(ctx.errorMessage),
  resolve: (ctx) => {
    const m = ctx.errorMessage.match(/\\begin\{([^}]+)\} ended by \\end\{([^}]+)\}/i);
    if (!m) return null;
    return {
      explanation: `Mismatched environment: started with '\\begin{${m[1]}}' but closed with '\\end{${m[2]}}'.`,
      originalSnippet: `\\end{${m[2]}}`,
      fixedSnippet: `\\end{${m[1]}}`,
      startLine: ctx.lineNum,
      endLine: ctx.lineNum,
      confidence: 'high',
      isOfflineFallback: true,
      patchKind: 'replace',
    };
  },
};

const missingPackageControlSequenceStrategy: LatexErrorStrategy = {
  id: 'undefined-control-sequence-package',
  matches: (ctx) => /undefined control sequence/i.test(ctx.errorMessage),
  resolve: (ctx) => {
    const cmdMatch = `${ctx.errorMessage} ${ctx.detail}`.match(/\\([a-zA-Z]+)/);
    const cmdName = cmdMatch?.[1];
    const pkg = cmdName ? MISSING_PACKAGE_BY_COMMAND[cmdName] : undefined;
    if (!cmdName || !pkg) return null;
    const primaryPkg = pkg.split(',')[0]!.trim();
    return buildPreamblePackageFixResult(
      ctx,
      `\\usepackage{${primaryPkg}}`,
      `Undefined control sequence \\${cmdName}. Include '\\usepackage{${primaryPkg}}'${pkg.includes(',') ? ` (or ${pkg})` : ''} in your preamble.`,
      'high',
    );
  },
};

const lonelyItemStrategy: LatexErrorStrategy = {
  id: 'lonely-item',
  matches: (ctx) => /lonely \\item|missing list environment/i.test(ctx.errorMessage),
  resolve: (ctx) => {
    const docSource = ctx.fullCode || ctx.surroundingCode;
    const baseLineOffset = ctx.fullCode ? 1 : ctx.windowStartLine;
    const docLines = docSource ? docSource.split('\n') : [];
    const isItemLine = (ln: string) => /^\s*\\item\b/.test(ln);

    let anchorIdx = docLines.findIndex(
      (ln, idx) => isItemLine(ln) && Math.abs(baseLineOffset + idx - ctx.lineNum) <= 2,
    );
    if (anchorIdx === -1) anchorIdx = docLines.findIndex(isItemLine);

    if (anchorIdx !== -1) {
      let startIdx = anchorIdx;
      let endIdx = anchorIdx;
      while (startIdx > 0 && isItemLine(docLines[startIdx - 1]!)) startIdx--;
      while (endIdx + 1 < docLines.length && isItemLine(docLines[endIdx + 1]!)) endIdx++;
      const blockLines = docLines.slice(startIdx, endIdx + 1);
      return {
        explanation:
          "Lonely '\\item' outside a list environment. Wrap the item block in '\\begin{itemize} ... \\end{itemize}'.",
        originalSnippet: blockLines.join('\n'),
        fixedSnippet: [
          '\\begin{itemize}',
          ...blockLines.map((ln) => `  ${ln.trim()}`),
          '\\end{itemize}',
        ].join('\n'),
        startLine: baseLineOffset + startIdx,
        endLine: baseLineOffset + endIdx,
        confidence: 'high',
        isOfflineFallback: true,
        patchKind: 'replace',
      };
    }

    const fallbackItem = ctx.currentLineText.trim() || '\\item';
    return {
      explanation:
        "Lonely '\\item' outside a list environment. Wrap the item in '\\begin{itemize} ... \\end{itemize}'.",
      originalSnippet: ctx.currentLineText,
      fixedSnippet: `\\begin{itemize}\n  ${fallbackItem}\n\\end{itemize}`,
      startLine: ctx.lineNum,
      endLine: ctx.lineNum,
      confidence: 'high',
      isOfflineFallback: true,
      patchKind: 'replace',
    };
  },
};

const missingItemInListStrategy: LatexErrorStrategy = {
  id: 'missing-item-in-list',
  matches: (ctx) =>
    /perhaps a missing \\item/i.test(ctx.errorMessage) || /missing \\item/i.test(ctx.errorMessage),
  resolve: (ctx) => {
    const trimmedProse = ctx.currentLineText.trimStart();
    return {
      explanation: "List environment (itemize, enumerate) contains text before any '\\item' declaration.",
      originalSnippet: ctx.currentLineText,
      fixedSnippet: trimmedProse ? `\\item ${trimmedProse}` : '\\item',
      startLine: ctx.lineNum,
      endLine: ctx.lineNum,
      confidence: 'high',
      isOfflineFallback: true,
      patchKind: 'replace',
    };
  },
};

const misplacedAmpersandStrategy: LatexErrorStrategy = {
  id: 'misplaced-alignment-ampersand',
  matches: (ctx) => /misplaced alignment tab character &/i.test(ctx.errorMessage),
  resolve: (ctx) => {
    let targetLine = ctx.currentLineText;
    let resolvedLineNum = ctx.lineNum;

    if (!findUnescapedChar(targetLine, '&') && ctx.fullCode) {
      const fullLines = ctx.fullCode.split('\n');
      for (
        let idx = Math.max(0, ctx.lineNum - 3);
        idx <= Math.min(fullLines.length - 1, ctx.lineNum + 1);
        idx++
      ) {
        if (findUnescapedChar(fullLines[idx]!, '&')) {
          targetLine = fullLines[idx]!;
          resolvedLineNum = idx + 1;
          break;
        }
      }
    }

    if (!findUnescapedChar(targetLine, '&')) return null;
    return {
      explanation:
        "Unescaped '&' outside a tabular/alignment environment. Escape literal ampersands as '\\&' (and prose percentages as '\\%').",
      originalSnippet: targetLine,
      fixedSnippet: escapeLineAmpersandsAndProsePercent(targetLine),
      startLine: resolvedLineNum,
      endLine: resolvedLineNum,
      confidence: 'high',
      isOfflineFallback: true,
      patchKind: 'replace',
    };
  },
};

const missingBeginDocumentStrategy: LatexErrorStrategy = {
  id: 'missing-begin-document',
  matches: (ctx) => /missing \\begin\{document\}/i.test(ctx.errorMessage),
  resolve: (ctx) => {
    const usepkgMatch = ctx.currentLineText.match(/^(\s*\\usepackage(?:\[[^\]]*\])?\{[^}]+\})(.+)$/);
    if (usepkgMatch) {
      return {
        explanation:
          "Text or formatting command appeared on a '\\usepackage' line in the preamble. Remove the stray content after '\\usepackage{...}'.",
        originalSnippet: ctx.currentLineText,
        fixedSnippet: usepkgMatch[1]!,
        startLine: ctx.lineNum,
        endLine: ctx.lineNum,
        confidence: 'high',
        isOfflineFallback: true,
        patchKind: 'replace',
      };
    }
    if (
      /^\s*\\(?:documentclass|usepackage|title|author|date|newcommand|renewcommand|pagestyle)\b/.test(
        ctx.currentLineText,
      )
    ) {
      return {
        explanation:
          "A preamble command triggered 'Missing \\begin{document}' due to stray text or syntax error on this line. Keep all '\\usepackage' declarations before '\\begin{document}'.",
        originalSnippet: ctx.currentLineText,
        fixedSnippet: '',
        startLine: ctx.lineNum,
        endLine: ctx.lineNum,
        confidence: 'medium',
        isOfflineFallback: true,
      };
    }
    return {
      explanation:
        "Content appeared before '\\begin{document}'. Ensure all body text starts after '\\begin{document}'.",
      originalSnippet: ctx.currentLineText,
      fixedSnippet: ctx.currentLineText
        ? `\\begin{document}\n${ctx.currentLineText}`
        : '\\begin{document}',
      startLine: ctx.lineNum,
      endLine: ctx.lineNum,
      confidence: 'high',
      isOfflineFallback: true,
      patchKind: 'replace',
    };
  },
};

const unicodeInputencStrategy: LatexErrorStrategy = {
  id: 'unicode-inputenc',
  matches: (ctx) =>
    /unicode character .* not set up for use with latex/i.test(ctx.errorMessage) ||
    /command \\dj unavailable in encoding ot1/i.test(ctx.errorMessage),
  resolve: (ctx) => {
    const combinedCtx = `${ctx.errorMessage} ${ctx.currentLineText} ${ctx.fullCode}`;
    const isVietnamese =
      VIETNAMESE_UNICODE_RE.test(combinedCtx) ||
      /command \\dj unavailable in encoding ot1/i.test(ctx.errorMessage);
    const explanation =
      'pdfLaTeX cannot render this Unicode character directly. Switch the compiler engine to XeLaTeX or LuaLaTeX, or add \\usepackage[T5]{fontenc} in the preamble for Vietnamese text.';

    if (isVietnamese) {
      return buildPreamblePackageFixResult(
        ctx,
        '\\usepackage[T5]{fontenc}\n\\usepackage[vietnamese]{babel}',
        explanation,
        'high',
      );
    }

    return {
      explanation,
      originalSnippet: ctx.currentLineText,
      fixedSnippet: '',
      startLine: ctx.lineNum,
      endLine: ctx.lineNum,
      confidence: 'medium',
      isOfflineFallback: true,
    };
  },
};

const missingDollarMathStrategy: LatexErrorStrategy = {
  id: 'missing-dollar-math',
  matches: (ctx) => /missing \$ inserted/i.test(ctx.errorMessage),
  resolve: (ctx) => ({
    explanation:
      'Mathematical symbol, subscript, or superscript used outside of math mode. Wrap the formula in $...$.',
    originalSnippet: ctx.currentLineText,
    fixedSnippet: ctx.currentLineText ? `$${ctx.currentLineText.trim()}$` : '$x$',
    startLine: ctx.lineNum,
    endLine: ctx.lineNum,
    confidence: 'medium',
    isOfflineFallback: true,
    patchKind: 'replace',
  }),
};

export const LATEX_ERROR_STRATEGIES: readonly LatexErrorStrategy[] = [
  environmentMismatchStrategy,
  missingPackageControlSequenceStrategy,
  lonelyItemStrategy,
  missingItemInListStrategy,
  misplacedAmpersandStrategy,
  missingBeginDocumentStrategy,
  unicodeInputencStrategy,
  missingDollarMathStrategy,
];

function extractTargetLineText(params: {
  lineNum: number;
  fullCode: string;
  surroundingCode: string;
  windowStartLine: number;
}): string {
  const { lineNum, fullCode, surroundingCode, windowStartLine } = params;
  if (fullCode) {
    const fullIndex = new LineOffsetsIndex(fullCode);
    if (lineNum >= 1 && lineNum <= fullIndex.lines) {
      return fullIndex.line(lineNum).text;
    }
  }
  if (surroundingCode) {
    const lines = surroundingCode.split('\n');
    if (lines.length > 0) {
      const idx = Math.min(lines.length - 1, Math.max(0, lineNum - windowStartLine));
      return lines[idx] ?? '';
    }
  }
  return '';
}

export function fixLatexError(params: AiErrorFixParams): AiErrorFixResult {
  const {
    errorMessage,
    errorLine = 1,
    detail = '',
    surroundingCode = '',
    windowStartLine,
    fullCode = '',
  } = params;

  const lineNum = errorLine || 1;
  const effectiveWindowStart =
    typeof windowStartLine === 'number' && windowStartLine >= 1
      ? windowStartLine
      : Math.max(1, lineNum - 3);

  const currentLineText = extractTargetLineText({
    lineNum,
    fullCode,
    surroundingCode,
    windowStartLine: effectiveWindowStart,
  });

  const ctx: LatexErrorContext = {
    errorMessage,
    detail,
    lineNum,
    currentLineText,
    fullCode,
    surroundingCode,
    windowStartLine: effectiveWindowStart,
  };

  for (const strategy of LATEX_ERROR_STRATEGIES) {
    if (strategy.matches(ctx)) {
      const resolved = strategy.resolve(ctx);
      if (resolved) return resolved;
    }
  }

  const cleanMsg = errorMessage
    .replace(/^!/g, '')
    .replace(/^LaTeX Error:\s*/i, '')
    .replace(/^Error:\s*/i, '')
    .trim();
  const cleanDetail =
    detail && !/^[@^~.?!\s]+$/.test(detail) && detail.length > 1 ? ` (${detail})` : '';

  return {
    explanation: cleanMsg
      ? `${cleanMsg}${cleanDetail}. Review the syntax at line ${lineNum}.`
      : `LaTeX syntax issue detected at line ${lineNum}. Check surrounding commands.`,
    originalSnippet: currentLineText || '',
    fixedSnippet: '',
    startLine: lineNum,
    endLine: lineNum,
    confidence: 'medium',
    isOfflineFallback: true,
  };
}
