/**
 * ai-error-assist.ts
 *
 * Types and deterministic offline fallback for LaTeX compiler error checks.
 */

export interface AiErrorFixParams {
  errorMessage: string;
  errorLine?: number;
  errorFile?: string;
  detail?: string;
  surroundingCode?: string;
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
}

/**
 * Lightweight fallback error check when AI Error Assist is offline or unreachable.
 */
export function fixLatexError(params: AiErrorFixParams): AiErrorFixResult {
  const { errorMessage, errorLine = 1, detail = '', surroundingCode = '' } = params;
  const lineNum = errorLine || 1;
  const lines = surroundingCode ? surroundingCode.split('\n') : [];
  const targetLineIndex =
    lines.length > 0
      ? Math.min(lines.length - 1, Math.max(0, lineNum - Math.max(1, lineNum - 3)))
      : 0;
  const currentLineText = lines.length > 0 ? lines[targetLineIndex] : '';

  const envMismatch = errorMessage.match(/\\begin\{([^}]+)\} ended by \\end\{([^}]+)\}/i);
  if (envMismatch) {
    return {
      explanation: `Mismatched environment: started with '\\begin{${envMismatch[1]}}' but closed with '\\end{${envMismatch[2]}}'.`,
      originalSnippet: `\\end{${envMismatch[2]}}`,
      fixedSnippet: `\\end{${envMismatch[1]}}`,
      startLine: lineNum,
      endLine: lineNum,
      confidence: 'high',
      isOfflineFallback: true,
    };
  }

  const packageMap: Record<string, string> = {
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

  if (/undefined control sequence/i.test(errorMessage)) {
    const cmdMatch = `${errorMessage} ${detail}`.match(/\\([a-zA-Z]+)/);
    const cmdName = cmdMatch?.[1];
    if (cmdName && packageMap[cmdName]) {
      const pkg = packageMap[cmdName];
      const primaryPkg = pkg.split(',')[0].trim();
      return {
        explanation: `Undefined control sequence \\${cmdName}. Include '\\usepackage{${primaryPkg}}'${pkg.includes(',') ? ` (or ${pkg})` : ''} in your preamble.`,
        originalSnippet: currentLineText,
        fixedSnippet: `\\usepackage{${primaryPkg}}`,
        startLine: lineNum,
        endLine: lineNum,
        confidence: 'high',
        isOfflineFallback: true,
      };
    }
  }

  if (
    /perhaps a missing \\item/i.test(errorMessage) ||
    /lonely \\item/i.test(errorMessage) ||
    /missing \\item/i.test(errorMessage)
  ) {
    const trimmedProse = currentLineText.trimStart();
    return {
      explanation: "List environment (itemize, enumerate) contains text before any '\\item' declaration.",
      originalSnippet: currentLineText,
      fixedSnippet: trimmedProse ? `\\item ${trimmedProse}` : '\\item',
      startLine: lineNum,
      endLine: lineNum,
      confidence: 'high',
      isOfflineFallback: true,
    };
  }

  if (/missing \\begin\{document\}/i.test(errorMessage)) {
    const usepkgMatch = currentLineText.match(/^(\s*\\usepackage(?:\[[^\]]*\])?\{[^}]+\})(.+)$/);
    if (usepkgMatch) {
      return {
        explanation: "Text or formatting command appeared on a '\\usepackage' line in the preamble. Remove the stray content after '\\usepackage{...}'.",
        originalSnippet: currentLineText,
        fixedSnippet: usepkgMatch[1],
        startLine: lineNum,
        endLine: lineNum,
        confidence: 'high',
        isOfflineFallback: true,
      };
    }
    if (/^\s*\\(?:documentclass|usepackage|title|author|date|newcommand|renewcommand|pagestyle)\b/.test(currentLineText)) {
      return {
        explanation: "A preamble command triggered 'Missing \\begin{document}' due to stray text or syntax error on this line. Keep all '\\usepackage' declarations before '\\begin{document}'.",
        originalSnippet: currentLineText,
        fixedSnippet: '',
        startLine: lineNum,
        endLine: lineNum,
        confidence: 'medium',
        isOfflineFallback: true,
      };
    }
    return {
      explanation: "Content appeared before '\\begin{document}'. Ensure all body text starts after '\\begin{document}'.",
      originalSnippet: currentLineText,
      fixedSnippet: currentLineText
        ? `\\begin{document}\n${currentLineText}`
        : '\\begin{document}',
      startLine: lineNum,
      endLine: lineNum,
      confidence: 'high',
      isOfflineFallback: true,
    };
  }

  if (
    /unicode character .* not set up for use with latex/i.test(errorMessage) ||
    /command \\dj unavailable in encoding ot1/i.test(errorMessage)
  ) {
    return {
      explanation:
        'pdfLaTeX cannot render this Unicode character directly. Switch the compiler engine to XeLaTeX or LuaLaTeX, or add \\usepackage[T5]{fontenc} in the preamble for Vietnamese text.',
      originalSnippet: currentLineText,
      fixedSnippet: '',
      startLine: lineNum,
      endLine: lineNum,
      confidence: 'medium',
      isOfflineFallback: true,
    };
  }

  if (/missing \$ inserted/i.test(errorMessage)) {
    return {
      explanation: 'Mathematical symbol, subscript, or superscript used outside of math mode. Wrap the formula in $...$.',
      originalSnippet: currentLineText,
      fixedSnippet: currentLineText ? `$${currentLineText.trim()}$` : '$x$',
      startLine: lineNum,
      endLine: lineNum,
      confidence: 'medium',
      isOfflineFallback: true,
    };
  }

  const cleanMsg = errorMessage
    .replace(/^!/g, '')
    .replace(/^LaTeX Error:\s*/i, '')
    .replace(/^Error:\s*/i, '')
    .trim();
  const cleanDetail = detail && !/^[@^~.?!\s]+$/.test(detail) && detail.length > 1 ? ` (${detail})` : '';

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
