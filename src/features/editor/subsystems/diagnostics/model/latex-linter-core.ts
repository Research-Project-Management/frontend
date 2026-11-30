/**
 * latex-linter-core.ts
 *
 * Types, cache invalidation hooks, and retracted-citation scanner for LaTeX Linting.
 */

export interface RetractedItemInfo {
  title?: string;
  reason?: string;
  nature?: string;
  noticeUrl?: string;
}

export interface LinterDiagnostic {
  from: number;
  to: number;
  severity: 'error' | 'warning' | 'info';
  message: string;
  source: string;
  code?: string;
}

export interface LinterOptions {
  projectId?: string;
  docId?: string;
  filePath?: string;
  knownBibKeys?: string[];
  knownBibKeysLower?: ReadonlySet<string>;
  knownLabels?: string[];
  knownLabelsSet?: ReadonlySet<string>;
  retractedCitationsMap?: Map<string, RetractedItemInfo>;
  retractedByLowerKey?: ReadonlyMap<string, RetractedItemInfo>;
}

const normalizedRetractedCache = new WeakMap<
  Map<string, RetractedItemInfo>,
  { readonly size: number; readonly byLower: ReadonlyMap<string, RetractedItemInfo> }
>();

function toLowerRetractedLookup(
  retractedCitationsMap?: Map<string, RetractedItemInfo>,
  retractedByLowerKey?: ReadonlyMap<string, RetractedItemInfo>,
): ReadonlyMap<string, RetractedItemInfo> | null {
  if (retractedByLowerKey) {
    return retractedByLowerKey.size > 0 ? retractedByLowerKey : null;
  }
  if (!retractedCitationsMap || retractedCitationsMap.size === 0) {
    return null;
  }
  const cached = normalizedRetractedCache.get(retractedCitationsMap);
  if (cached && cached.size === retractedCitationsMap.size) {
    return cached.byLower;
  }
  const byLower = new Map<string, RetractedItemInfo>();
  for (const [k, v] of retractedCitationsMap) {
    byLower.set(k.toLowerCase(), v);
  }
  normalizedRetractedCache.set(retractedCitationsMap, {
    size: retractedCitationsMap.size,
    byLower,
  });
  return byLower;
}

/**
 * Scans cited keys against `retractedByLowerKey` in O(1) per citation key to surface academic retraction alerts.
 */
export function scanRetractedCitations(
  text: string,
  retractedCitationsMap?: Map<string, RetractedItemInfo>,
  retractedByLowerKey?: ReadonlyMap<string, RetractedItemInfo>,
): LinterDiagnostic[] {
  const lowerLookup = toLowerRetractedLookup(retractedCitationsMap, retractedByLowerKey);
  if (!text || !lowerLookup || !text.includes('cite')) {
    return [];
  }

  const diagnostics: LinterDiagnostic[] = [];
  const citeRegex =
    /\\(?:auto|paren|text|foot|no|new|short)?cite(?:p|t|alt|alp|author|year|date|num|a)?\*?(?:\[[^\]]*\])*\{([^}]*)\}/g;

  let match: RegExpExecArray | null;
  while ((match = citeRegex.exec(text)) !== null) {
    const rawArg = match[1] ?? '';
    const openBraceOffset = match.index + match[0].lastIndexOf('{') + 1;
    let cursor = 0;

    for (const part of rawArg.split(',')) {
      const key = part.trim();
      const keyOffsetInPart = part.indexOf(key);
      const keyFrom = openBraceOffset + cursor + (keyOffsetInPart >= 0 ? keyOffsetInPart : 0);
      const keyTo = keyFrom + key.length;
      cursor += part.length + 1;

      if (!key) continue;
      const retractedInfo = lowerLookup.get(key.toLowerCase());
      if (retractedInfo) {
        const rawNature = retractedInfo.nature?.trim();
        const natureSuffix =
          rawNature && rawNature.toLowerCase() !== 'retracted publication'
            ? ` (${rawNature})`
            : '';
        const titlePart = retractedInfo.title ? ` ("${retractedInfo.title}")` : '';
        const reasonStr = retractedInfo.reason ? ` — ${retractedInfo.reason}` : '';
        diagnostics.push({
          from: keyFrom,
          to: keyTo,
          severity: 'warning',
          message: `Retracted publication: '${key}'${titlePart}${natureSuffix}${reasonStr}.`,
          source: 'Retraction check',
        });
      }
    }
  }

  return diagnostics;
}

/**
 * Synchronous helper preserved for backwards compatibility; returns retracted citation
 * diagnostics synchronously while full AST linting is performed via backend `diagnostics.lint`.
 */
export function runLatexLinter(text: string, options: LinterOptions = {}): LinterDiagnostic[] {
  if (!text || !text.trim()) return [];
  return scanRetractedCitations(text, options.retractedCitationsMap, options.retractedByLowerKey);
}

export function isAsciiAlphaCode(code: number): boolean {
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

export function isCommandCharCode(code: number): boolean {
  return isAsciiAlphaCode(code) || code === 64 /* '@' */ || code === 42 /* '*' */;
}

export function isMacroLeadCode(code: number): boolean {
  return (
    code === 110 /* 'n' newcommand */ ||
    code === 114 /* 'r' renewcommand */ ||
    code === 112 /* 'p' providecommand */ ||
    code === 68 /* 'D' DeclareRobustCommand */ ||
    code === 100 /* 'd' def */ ||
    code === 101 /* 'e' edef */ ||
    code === 103 /* 'g' gdef */ ||
    code === 120 /* 'x' xdef */
  );
}

export function isWhitespaceCode(code: number): boolean {
  return code === 32 || code === 9 || code === 10 || code === 13 || code === 12;
}

export function maskNovalidateBlocks(text: string): string {
  if (!text.includes('novalidate')) return text;
  const lines = text.split('\n');
  let inNovalidate = false;
  let mutated = false;
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i]!.trim();
    if (trimmed === '%begin novalidate') {
      inNovalidate = true;
      lines[i] = ' '.repeat(lines[i]!.length);
      mutated = true;
      continue;
    }
    if (trimmed === '%end novalidate') {
      inNovalidate = false;
      lines[i] = ' '.repeat(lines[i]!.length);
      mutated = true;
      continue;
    }
    if (inNovalidate) {
      lines[i] = ' '.repeat(lines[i]!.length);
      mutated = true;
    }
  }
  return mutated ? lines.join('\n') : text;
}
