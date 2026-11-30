/**
 * local-latex-linter.ts
 *
 * Pure, synchronous, zero-network real-time LaTeX syntax linter powered by
 * the shared `latex-scanner` kernel.
 *
 * Complexity guarantees:
 * - Strict O(N) time and zero per-backslash substring slicing even on 1 MB single-line
 *   `pgfplots` files with 30,000+ `\\` row breaks (charCode dispatch + sticky `/y` regexes).
 * - Graceful degradation above `MAX_SYNC_LINT_DOC_CHARS` (2,000,000 chars) on main thread.
 */

import {
  isEscapedAt,
  maskLatexRegionsPreservingLayout,
  readBalancedGroup,
  scanLatexRegions,
  type LatexLexMode,
} from '@/features/editor/domain/latex/latex-scanner';
import {
  isAsciiAlphaCode,
  isCommandCharCode,
  isMacroLeadCode,
  isWhitespaceCode,
  maskNovalidateBlocks,
  scanRetractedCitations,
  type LinterDiagnostic,
  type LinterOptions,
} from './latex-linter-core';

export const MAX_SYNC_LINT_DOC_CHARS = 2_000_000;

const HARD_SYNTAX_ERROR_CODES = new Set([
  'UNBALANCED_BRACES',
  'ENVIRONMENT_MISMATCH',
  'MISSING_MATH_DELIMITER',
]);

const COMMENT_AND_VERBATIM_MODES: ReadonlySet<LatexLexMode> = new Set(['comment', 'verbatim']);

const IFFALSE_STICKY_RE = /\\iffalse\b/y;
const COND_NESTING_RE = /\\(if(?!f\b)[a-zA-Z]*|fi)\b/g;
const MACRO_DECL_STICKY_RE =
  /\\(newcommand|renewcommand|providecommand|DeclareRobustCommand|def|edef|gdef|xdef)\*?(?![a-zA-Z@])/y;
const BEGIN_ENV_STICKY_RE = /\\begin\s*\{([^}]+)\}/y;
const END_ENV_STICKY_RE = /\\end\s*\{([^}]+)\}/y;
const LABEL_SCAN_RE = /\\label\{([^}]+)\}/g;
const CITE_SCAN_RE =
  /\\(?:auto|paren|text|foot|no|new|short)?cite(?:p|t|alt|alp|author|year|date|num|a)?\*?(?:\[[^\]]*\])*\{([^}]*)\}/g;
const REF_SCAN_RE = /\\(?:eq|page|auto|name|v)?[cC]?ref\*?\{([^}]+)\}/g;

export function hasHardSyntaxErrors(
  diagnostics: ReadonlyArray<{ severity?: string; code?: string; source?: string }>,
): boolean {
  return diagnostics.some(
    (d) =>
      d.severity === 'error' &&
      (d.code ? HARD_SYNTAX_ERROR_CODES.has(d.code) : true),
  );
}

function maskRangePreservingNewlines(source: string, from: number, to: number): string {
  const span = source.slice(from, to);
  return span.includes('\n') ? span.replace(/[^\n]/g, ' ') : ' '.repeat(span.length);
}

/**
 * Masks `\iffalse ... \fi` blocks and single/multi-line macro definitions
 * across balanced `{...}` groups with O(N) sticky `/y` matching (zero substring slicing).
 */
function maskIfFalseAndMacroDefinitions(codeMasked: string): string {
  const edits: Array<{ from: number; to: number }> = [];
  let i = 0;
  const len = codeMasked.length;

  while (i < len) {
    const slash = codeMasked.indexOf('\\', i);
    if (slash === -1) break;

    const nextCode = codeMasked.charCodeAt(slash + 1);
    if (nextCode === 92 /* '\\' */) {
      i = slash + 2;
      continue;
    }
    if (isEscapedAt(codeMasked, slash)) {
      i = slash + 1;
      continue;
    }

    if (nextCode === 105 /* 'i' */) {
      IFFALSE_STICKY_RE.lastIndex = slash;
      if (IFFALSE_STICKY_RE.test(codeMasked)) {
        let depth = 1;
        COND_NESTING_RE.lastIndex = slash + 8;
        let m: RegExpExecArray | null;
        let endPos = len;
        while ((m = COND_NESTING_RE.exec(codeMasked)) !== null) {
          if (m[1] === 'fi') {
            depth--;
            if (depth === 0) {
              endPos = m.index + m[0].length;
              break;
            }
          } else {
            depth++;
          }
        }
        edits.push({ from: slash, to: endPos });
        i = endPos;
        continue;
      }
    }

    if (isMacroLeadCode(nextCode)) {
      MACRO_DECL_STICKY_RE.lastIndex = slash;
      const macroDecl = MACRO_DECL_STICKY_RE.exec(codeMasked);
      if (macroDecl) {
        const cmdKind = macroDecl[1]!;
        let cursor = slash + macroDecl[0].length;
        while (cursor < len && isWhitespaceCode(codeMasked.charCodeAt(cursor))) cursor++;

        if (cmdKind === 'def' || cmdKind === 'edef' || cmdKind === 'gdef' || cmdKind === 'xdef') {
          if (codeMasked.charCodeAt(cursor) === 92) {
            cursor++;
            if (cursor < len && !isCommandCharCode(codeMasked.charCodeAt(cursor))) cursor++;
            else {
              while (cursor < len && (isAsciiAlphaCode(codeMasked.charCodeAt(cursor)) || codeMasked.charCodeAt(cursor) === 64)) {
                cursor++;
              }
            }
          }
          while (cursor < len && codeMasked[cursor] !== '{' && codeMasked[cursor] !== '\n') cursor++;
          const bodyGrp = codeMasked[cursor] === '{' ? readBalancedGroup(codeMasked, cursor) : null;
          if (bodyGrp) {
            edits.push({ from: slash, to: bodyGrp.closeIndex + 1 });
            i = bodyGrp.closeIndex + 1;
            continue;
          }
        } else {
          if (codeMasked[cursor] === '{') {
            const nameGrp = readBalancedGroup(codeMasked, cursor);
            if (nameGrp) cursor = nameGrp.closeIndex + 1;
          } else if (codeMasked.charCodeAt(cursor) === 92) {
            cursor++;
            if (cursor < len && !isCommandCharCode(codeMasked.charCodeAt(cursor))) cursor++;
            else while (cursor < len && isCommandCharCode(codeMasked.charCodeAt(cursor))) cursor++;
          }

          for (let optIdx = 0; optIdx < 2; optIdx++) {
            while (cursor < len && isWhitespaceCode(codeMasked.charCodeAt(cursor))) cursor++;
            if (codeMasked[cursor] === '[') {
              const optGrp = readBalancedGroup(codeMasked, cursor);
              if (optGrp) cursor = optGrp.closeIndex + 1;
            }
          }

          while (cursor < len && isWhitespaceCode(codeMasked.charCodeAt(cursor))) cursor++;
          const bodyGrp = codeMasked[cursor] === '{' ? readBalancedGroup(codeMasked, cursor) : null;
          if (bodyGrp) {
            edits.push({ from: slash, to: bodyGrp.closeIndex + 1 });
            i = bodyGrp.closeIndex + 1;
            continue;
          }
        }
      }
    }

    i = slash + 1;
  }

  if (edits.length === 0) return codeMasked;
  const chunks: string[] = [];
  let cursor = 0;
  for (const edit of edits) {
    if (edit.from < cursor) continue;
    chunks.push(
      codeMasked.slice(cursor, edit.from),
      maskRangePreservingNewlines(codeMasked, edit.from, edit.to),
    );
    cursor = edit.to;
  }
  chunks.push(codeMasked.slice(cursor));
  return chunks.join('');
}

interface ActiveMathState {
  readonly kind: '$' | '$$' | '\\(' | '\\[';
  readonly startOffset: number;
}

export function runLocalLatexSyntaxLinter(
  text: string,
  options: LinterOptions = {},
): LinterDiagnostic[] {
  if (!text || text.length > MAX_SYNC_LINT_DOC_CHARS || !text.trim()) return [];
  if (/^%novalidate\b/m.test(text)) {
    return scanRetractedCitations(
      text,
      options.retractedCitationsMap,
      options.retractedByLowerKey,
    );
  }

  const diagnostics: LinterDiagnostic[] = [];
  const novalidateMasked = maskNovalidateBlocks(text);
  const regions = scanLatexRegions(novalidateMasked);
  const codeAndCommentsMasked = maskLatexRegionsPreservingLayout(
    novalidateMasked,
    COMMENT_AND_VERBATIM_MODES,
    regions,
  );
  const lintBuffer = maskIfFalseAndMacroDefinitions(codeAndCommentsMasked);

  const rawLines = novalidateMasked.split('\n');
  const lintLines = lintBuffer.split('\n');
  const lineStarts: number[] = new Array(lintLines.length);
  let cursorOffset = 0;
  for (let i = 0; i < lintLines.length; i++) {
    lineStarts[i] = cursorOffset;
    cursorOffset += lintLines[i]!.length + 1;
  }

  const knownBibLowerSet: ReadonlySet<string> | null =
    options.knownBibKeysLower && options.knownBibKeysLower.size > 0
      ? options.knownBibKeysLower
      : options.knownBibKeys && options.knownBibKeys.length > 0
        ? new Set(options.knownBibKeys.map((k) => k.toLowerCase()))
        : null;
  const knownLabelSet: ReadonlySet<string> | null =
    options.knownLabelsSet && options.knownLabelsSet.size > 0
      ? options.knownLabelsSet
      : options.knownLabels && options.knownLabels.length > 0
        ? new Set(options.knownLabels)
        : null;

  const seenLabels = new Set<string>();
  const envStack: Array<{ name: string; offset: number; len: number }> = [];
  const braceStack: Array<{ offset: number }> = [];
  let activeMath: ActiveMathState | null = null;

  for (let lineIdx = 0; lineIdx < lintLines.length; lineIdx++) {
    const rawLine = rawLines[lineIdx] ?? '';
    const codeLine = lintLines[lineIdx]!;
    const lineStart = lineStarts[lineIdx]!;

    if (!rawLine.trim()) {
      if (activeMath?.kind === '$') {
        diagnostics.push({
          from: activeMath.startOffset,
          to: Math.min(activeMath.startOffset + 1, text.length),
          severity: 'error',
          message: 'Unclosed inline math delimiter "$" before blank line.',
          source: 'LaTeX Linter',
          code: 'MISSING_MATH_DELIMITER',
        });
        activeMath = null;
      } else if (activeMath?.kind === '\\(') {
        diagnostics.push({
          from: activeMath.startOffset,
          to: Math.min(activeMath.startOffset + 2, text.length),
          severity: 'error',
          message: 'Unclosed inline math delimiter "\\(" before blank line.',
          source: 'LaTeX Linter',
          code: 'MISSING_MATH_DELIMITER',
        });
        activeMath = null;
      }
      continue;
    }

    if (!codeLine.trim()) continue;

    if (codeLine.includes('\\label{')) {
      LABEL_SCAN_RE.lastIndex = 0;
      let labelMatch: RegExpExecArray | null;
      while ((labelMatch = LABEL_SCAN_RE.exec(codeLine)) !== null) {
        const label = labelMatch[1]?.trim();
        if (label) seenLabels.add(label);
      }
    }

    if (knownBibLowerSet && codeLine.includes('cite')) {
      CITE_SCAN_RE.lastIndex = 0;
      let citeMatch: RegExpExecArray | null;
      while ((citeMatch = CITE_SCAN_RE.exec(codeLine)) !== null) {
        const rawKeys = citeMatch[1] ?? '';
        const openBraceOffset = lineStart + citeMatch.index + citeMatch[0].lastIndexOf('{') + 1;
        let partOffset = 0;
        for (const rawPart of rawKeys.split(',')) {
          const key = rawPart.trim();
          const tokenOffset = rawPart.indexOf(key);
          const keyFrom = openBraceOffset + partOffset + (tokenOffset >= 0 ? tokenOffset : 0);
          partOffset += rawPart.length + 1;
          if (!key || key === '*') continue;
          if (!knownBibLowerSet.has(key.toLowerCase())) {
            diagnostics.push({
              from: keyFrom,
              to: keyFrom + key.length,
              severity: 'warning',
              message: `Citation key "${key}" not found in project bibliography (.bib).`,
              source: 'LaTeX Linter',
              code: 'UNDEFINED_CITATION',
            });
          }
        }
      }
    }

    if (knownLabelSet && codeLine.includes('ref')) {
      REF_SCAN_RE.lastIndex = 0;
      let refMatch: RegExpExecArray | null;
      while ((refMatch = REF_SCAN_RE.exec(codeLine)) !== null) {
        const rawLabels = refMatch[1] ?? '';
        const openBraceOffset = lineStart + refMatch.index + refMatch[0].lastIndexOf('{') + 1;
        let partOffset = 0;
        for (const rawPart of rawLabels.split(',')) {
          const label = rawPart.trim();
          const tokenOffset = rawPart.indexOf(label);
          const labelFrom = openBraceOffset + partOffset + (tokenOffset >= 0 ? tokenOffset : 0);
          partOffset += rawPart.length + 1;
          if (!label) continue;
          if (!knownLabelSet.has(label) && !seenLabels.has(label)) {
            diagnostics.push({
              from: labelFrom,
              to: labelFrom + label.length,
              severity: 'warning',
              message: `Reference label "${label}" is not defined in project files.`,
              source: 'LaTeX Linter',
              code: 'UNDEFINED_REFERENCE',
            });
          }
        }
      }
    }

    let i = 0;
    const lineLen = codeLine.length;
    while (i < lineLen) {
      const code = codeLine.charCodeAt(i);

      if (code === 92 /* '\\' */) {
        const nextCode = codeLine.charCodeAt(i + 1);
        if (nextCode === 92 /* '\\' */) {
          i += 2;
          continue;
        }
        if (nextCode === 40 /* '(' */) {
          if (!activeMath) activeMath = { kind: '\\(', startOffset: lineStart + i };
          i += 2;
          continue;
        }
        if (nextCode === 41 /* ')' */) {
          if (activeMath?.kind === '\\(') {
            activeMath = null;
          } else if (!activeMath) {
            diagnostics.push({
              from: lineStart + i,
              to: lineStart + i + 2,
              severity: 'error',
              message: 'Unmatched closing inline math delimiter "\\)".',
              source: 'LaTeX Linter',
              code: 'MISSING_MATH_DELIMITER',
            });
          }
          i += 2;
          continue;
        }
        if (nextCode === 91 /* '[' */) {
          if (!activeMath) activeMath = { kind: '\\[', startOffset: lineStart + i };
          i += 2;
          continue;
        }
        if (nextCode === 93 /* ']' */) {
          if (activeMath?.kind === '\\[') {
            activeMath = null;
          } else if (!activeMath) {
            diagnostics.push({
              from: lineStart + i,
              to: lineStart + i + 2,
              severity: 'error',
              message: 'Unmatched closing display math delimiter "\\]".',
              source: 'LaTeX Linter',
              code: 'MISSING_MATH_DELIMITER',
            });
          }
          i += 2;
          continue;
        }

        if (nextCode === 98 /* 'b' */) {
          BEGIN_ENV_STICKY_RE.lastIndex = i;
          const beginMatch = BEGIN_ENV_STICKY_RE.exec(codeLine);
          if (beginMatch?.[1]) {
            envStack.push({
              name: beginMatch[1].trim(),
              offset: lineStart + i,
              len: beginMatch[0].length,
            });
            i += beginMatch[0].length;
            continue;
          }
        } else if (nextCode === 101 /* 'e' */) {
          END_ENV_STICKY_RE.lastIndex = i;
          const endMatch = END_ENV_STICKY_RE.exec(codeLine);
          if (endMatch?.[1]) {
            const endName = endMatch[1].trim();
            const endFrom = lineStart + i;
            const endTo = endFrom + endMatch[0].length;
            const top = envStack[envStack.length - 1];
            if (!top) {
              diagnostics.push({
                from: endFrom,
                to: endTo,
                severity: 'error',
                message: `Stray \\end{${endName}} with no matching \\begin{${endName}}.`,
                source: 'LaTeX Linter',
                code: 'ENVIRONMENT_MISMATCH',
              });
            } else if (top.name === endName) {
              envStack.pop();
            } else {
              let matchIdx = -1;
              for (let k = envStack.length - 1; k >= 0; k--) {
                if (envStack[k]!.name === endName) {
                  matchIdx = k;
                  break;
                }
              }
              if (matchIdx === -1) {
                diagnostics.push({
                  from: endFrom,
                  to: endTo,
                  severity: 'error',
                  message: `\\begin{${top.name}} ended by \\end{${endName}}.`,
                  source: 'LaTeX Linter',
                  code: 'ENVIRONMENT_MISMATCH',
                });
              } else {
                while (envStack.length - 1 > matchIdx) {
                  const unclosed = envStack.pop()!;
                  diagnostics.push({
                    from: unclosed.offset,
                    to: unclosed.offset + unclosed.len,
                    severity: 'error',
                    message: `Unclosed environment \\begin{${unclosed.name}} before \\end{${endName}}.`,
                    source: 'LaTeX Linter',
                    code: 'ENVIRONMENT_MISMATCH',
                  });
                }
                envStack.pop();
              }
            }
            i += endMatch[0].length;
            continue;
          }
        }

        if (i + 1 < lineLen && !isAsciiAlphaCode(nextCode)) {
          i += 2;
        } else {
          i++;
          while (i < lineLen && isCommandCharCode(codeLine.charCodeAt(i))) i++;
        }
        continue;
      }

      if (code === 36 /* '$' */) {
        if (codeLine.charCodeAt(i + 1) === 36) {
          if (!activeMath) activeMath = { kind: '$$', startOffset: lineStart + i };
          else if (activeMath.kind === '$$') activeMath = null;
          i += 2;
        } else {
          if (!activeMath) activeMath = { kind: '$', startOffset: lineStart + i };
          else if (activeMath.kind === '$') activeMath = null;
          i++;
        }
        continue;
      }

      if (code === 123 /* '{' */) {
        braceStack.push({ offset: lineStart + i });
      } else if (code === 125 /* '}' */) {
        if (braceStack.length === 0) {
          diagnostics.push({
            from: lineStart + i,
            to: lineStart + i + 1,
            severity: 'error',
            message: 'Unmatched closing brace "}".',
            source: 'LaTeX Linter',
            code: 'UNBALANCED_BRACES',
          });
        } else {
          braceStack.pop();
        }
      }

      i++;
    }
  }

  for (const unclosedBrace of braceStack.slice(-5)) {
    diagnostics.push({
      from: unclosedBrace.offset,
      to: Math.min(unclosedBrace.offset + 1, text.length),
      severity: 'error',
      message: 'Unclosed opening brace "{".',
      source: 'LaTeX Linter',
      code: 'UNBALANCED_BRACES',
    });
  }

  for (const unclosedEnv of envStack) {
    diagnostics.push({
      from: unclosedEnv.offset,
      to: unclosedEnv.offset + unclosedEnv.len,
      severity: 'error',
      message: `Unclosed environment \\begin{${unclosedEnv.name}}.`,
      source: 'LaTeX Linter',
      code: 'ENVIRONMENT_MISMATCH',
    });
  }

  if (activeMath) {
    const labelByKind: Record<ActiveMathState['kind'], { len: number; msg: string }> = {
      '$$': { len: 2, msg: 'Unclosed display math delimiter "$$".' },
      '\\[': { len: 2, msg: 'Unclosed display math delimiter "\\[".' },
      '$': { len: 1, msg: 'Unclosed inline math delimiter "$".' },
      '\\(': { len: 2, msg: 'Unclosed inline math delimiter "\\(".' },
    };
    const meta = labelByKind[activeMath.kind];
    diagnostics.push({
      from: activeMath.startOffset,
      to: Math.min(activeMath.startOffset + meta.len, text.length),
      severity: 'error',
      message: meta.msg,
      source: 'LaTeX Linter',
      code: 'MISSING_MATH_DELIMITER',
    });
  }

  const retracted = scanRetractedCitations(
    text,
    options.retractedCitationsMap,
    options.retractedByLowerKey,
  );
  return [...diagnostics, ...retracted];
}
