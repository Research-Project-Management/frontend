/**
 * latex-citation-hover.ts
 *
 * CodeMirror 6 Hover Tooltip for LaTeX & Markdown Citations (Engines Layer).
 * Location: `features/editor/engines/extensions/latex-citation-hover.ts`
 *
 * Inspects hovered text for citation commands (\cite{...}, \citep{...}, [@key], @key)
 * and displays an instant rich metadata card with:
 * - Culturally formatted Vietnamese/Western authors
 * - Publication title, journal/venue, year, DOI
 * - In-text citation preview: (Nguyễn Văn An và c.s., 2024)
 * - Source indicator (project .bib vs workspace library)
 * - Self-healing fallback for unresolved citation keys with shortcut prompt and 1-click picker opener
 */

import { hoverTooltip, type Tooltip, type EditorView } from '@codemirror/view';
import { latexSymbolsIndex } from '@/features/editor/domain/latex/latex-symbols-index';
import type { BibEntry } from '@/features/editor/domain/latex/bib-parser';
import {
  LATEX_CITE_REGEX,
  PANDOC_BRACKET_REGEX,
  formatInTextCitationPreview,
  buildSafeDoiLink,
  isSafeHttpUrl,
} from '../model/formatter';
import { formatRetractionReason } from '@/features/library/domain/system-views.policy';
import {
  documentFacade,
  editorCommandBus,
  lruDocumentCache,
  usePageStore,
  workspaceCoordinator,
} from '@/features/editor/core';

const EXTERNAL_LINK_SVG =
  '<svg class="size-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7"/><path d="M7 7h10v10"/></svg>';

interface FileLookupCandidate {
  id: string;
  docId?: string | null;
  path?: string | null;
  title?: string | null;
  name?: string | null;
}

function isFileLookupCandidate(val: object | null | undefined): val is FileLookupCandidate {
  if (!val || typeof val !== 'object') return false;
  return 'id' in val && typeof val.id === 'string' && val.id.length > 0;
}

function normalizeBibLookupPath(raw: string): string {
  return raw.replace(/\\/g, '/').replace(/^(?:\.\/)+/, '').replace(/^\/+/, '').trim();
}

function resolveBibFileTarget(sourceFile: string): { fileId: string; filePath: string } {
  const cleanPath = normalizeBibLookupPath(sourceFile);
  const lowerPath = cleanPath.toLowerCase();
  const baseName = lowerPath.split('/').pop() || lowerPath;

  const storeState = usePageStore.getState();
  const storeRecord: Record<string, object | string | boolean | null | undefined> = { ...storeState };
  const rawStoreFiles = Array.isArray(storeRecord.files) ? storeRecord.files : [];
  const storeFiles = rawStoreFiles.filter(isFileLookupCandidate);
  const coordinatorFiles: FileLookupCandidate[] = workspaceCoordinator.getProjectFiles?.() ?? [];
  const overlayFiles: FileLookupCandidate[] = documentFacade.getOverlayFiles?.() ?? [];
  const extraPages: FileLookupCandidate[] = [];
  if (storeState.activeFilePage) extraPages.push(storeState.activeFilePage);
  if (storeState.currentPage) extraPages.push(storeState.currentPage);
  const allCandidates = [...storeFiles, ...coordinatorFiles, ...overlayFiles, ...extraPages];

  const getCandidatePaths = (f: FileLookupCandidate): string[] =>
    [f.path, f.title, f.name]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .map(normalizeBibLookupPath);

  const exactMatch =
    allCandidates.find((f) =>
      getCandidatePaths(f).some((p) => p.toLowerCase() === lowerPath),
    ) ||
    allCandidates.find((f) =>
      getCandidatePaths(f).some((p) => {
        const lower = p.toLowerCase();
        return lower === baseName || lower.endsWith(`/${baseName}`);
      }),
    );

  if (exactMatch) {
    const resolvedId = exactMatch.docId || exactMatch.id;
    const resolvedPath =
      exactMatch.path || exactMatch.title || exactMatch.name || cleanPath || sourceFile;
    return { fileId: resolvedId, filePath: normalizeBibLookupPath(resolvedPath) || sourceFile };
  }

  const cached = lruDocumentCache.findByPath(cleanPath) || lruDocumentCache.findByPath(sourceFile);
  if (cached?.fileId) {
    return { fileId: cached.fileId, filePath: cleanPath || sourceFile };
  }

  return { fileId: sourceFile, filePath: cleanPath || sourceFile };
}

/**
 * Standalone inline @citekey in markdown text
 */
const INLINE_CITEKEY_REGEX = /(^|[\s(])@([a-zA-Z0-9_:-]+)/g;

const PANDOC_AT_KEY_REGEX = /@([a-zA-Z0-9_:-]+)/g;

export function citationHoverSource(
  view: EditorView,
  pos: number,
): Tooltip | null {
  const line = view.state.doc.lineAt(pos);
  const lineText = line.text;
  if (lineText.indexOf('\\') === -1 && lineText.indexOf('@') === -1) {
    return null;
  }
  const col = pos - line.from;

  // 1. Check LaTeX citation macros on current line
  if (lineText.indexOf('cite') !== -1) {
    LATEX_CITE_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = LATEX_CITE_REGEX.exec(lineText)) !== null) {
      const fullMatch = match[0];
      const rawKeys = match[1];
      const braceIdx = fullMatch.indexOf('{');
      if (braceIdx === -1) continue;

      const innerStartCol = match.index + braceIdx + 1;
      const innerEndCol = innerStartCol + rawKeys.length;

      if (col >= innerStartCol && col <= innerEndCol) {
        // Find which specific comma-separated key is under the cursor
        let offset = innerStartCol;
        const segments = rawKeys.split(',');
        for (const seg of segments) {
          const segStart = offset;
          const segEnd = segStart + seg.length;
          offset = segEnd + 1; // +1 for comma

          const trimmed = seg.trim();
          if (!trimmed) continue;

          const leadingSpace = seg.indexOf(trimmed);
          const keyFrom = segStart + leadingSpace;
          const keyTo = keyFrom + trimmed.length;

          if (col >= keyFrom && col <= keyTo) {
            return createCitationTooltip(line.from + keyFrom, line.from + keyTo, trimmed);
          }
        }
      }
    }
  }

  // 2. Check Pandoc bracketed citations [@key1; @key2] and inline @citekey
  if (lineText.indexOf('@') !== -1) {
    let match: RegExpExecArray | null;
    PANDOC_BRACKET_REGEX.lastIndex = 0;
    while ((match = PANDOC_BRACKET_REGEX.exec(lineText)) !== null) {
      const bracketContent = match[1];
      const bracketStartCol = match.index + 1; // skip '['
      const bracketEndCol = bracketStartCol + bracketContent.length;

      if (col >= bracketStartCol && col <= bracketEndCol) {
        PANDOC_AT_KEY_REGEX.lastIndex = 0;
        let atMatch: RegExpExecArray | null;
        while ((atMatch = PANDOC_AT_KEY_REGEX.exec(bracketContent)) !== null) {
          const key = atMatch[1];
          const keyStart = bracketStartCol + atMatch.index;
          const keyEnd = keyStart + 1 + key.length;

          if (col >= keyStart && col <= keyEnd) {
            return createCitationTooltip(line.from + keyStart, line.from + keyEnd, key);
          }
        }
      }
    }

    // 3. Check standalone inline @citekey in Markdown prose
    INLINE_CITEKEY_REGEX.lastIndex = 0;
    while ((match = INLINE_CITEKEY_REGEX.exec(lineText)) !== null) {
      const prefixLen = match[1].length;
      const key = match[2];
      const keyStart = match.index + prefixLen; // '@' position
      const keyEnd = keyStart + 1 + key.length;

      if (col >= keyStart && col <= keyEnd) {
        return createCitationTooltip(line.from + keyStart, line.from + keyEnd, key);
      }
    }
  }

  return null;
}

export const latexCitationHoverTooltip = hoverTooltip(citationHoverSource, { hideOnChange: true });

/**
 * Creates the CodeMirror Tooltip object with custom DOM card for a citation key
 */
function createCitationTooltip(from: number, to: number, citeKey: string): Tooltip {
  const entry = latexSymbolsIndex.getCitationByKey(citeKey);

  return {
    pos: from,
    end: to,
    above: true,
    create() {
      const dom = document.createElement('div');
      dom.className =
        'cm-citation-hover-card p-3.5 bg-popover text-popover-foreground border border-border rounded-md shadow-overlay text-xs max-w-sm sm:max-w-md select-text pointer-events-auto leading-relaxed';

      if (entry) {
        renderResolvedCard(dom, entry, citeKey);
      } else {
        renderUnresolvedCard(dom, citeKey);
      }

      return { dom };
    },
  };
}

/**
 * Renders rich card when citation key is resolved in .bib or workspace library
 */
function renderResolvedCard(container: HTMLElement, entry: BibEntry, citeKey: string): void {
  const typeStr = (entry.type || 'article').toUpperCase();
  const inTextPreview = formatInTextCitationPreview(entry);

  // 1. Header Row (Type badge, Citekey, Source)
  const header = document.createElement('div');
  header.className = 'flex items-center justify-between gap-2 pb-2 mb-2 border-b border-border/60';

  const leftPills = document.createElement('div');
  leftPills.className = 'flex items-center gap-1.5 flex-wrap';

  const typeBadge = document.createElement('span');
  typeBadge.className =
    'px-1.5 py-0.5 rounded-sm text-10 font-semibold tracking-normal bg-primary/15 text-primary border border-primary/20';
  typeBadge.textContent = typeStr;
  leftPills.appendChild(typeBadge);

  const keyPill = document.createElement('span');
  keyPill.className =
    'font-mono text-11 font-medium text-foreground bg-muted/60 border border-border/60 px-1.5 py-0.5 rounded-sm';
  keyPill.textContent = `@${entry.key || citeKey}`;
  leftPills.appendChild(keyPill);

  if (entry.isRetracted) {
    const retractedBadge = document.createElement('span');
    retractedBadge.className =
      'px-1.5 py-0.5 rounded-sm text-10 font-semibold bg-destructive/15 text-destructive border border-destructive/30 tracking-normal flex items-center gap-1';
    retractedBadge.innerHTML = '<span>Retracted</span>';
    leftPills.appendChild(retractedBadge);
  }

  header.appendChild(leftPills);

  const sourceBadge = document.createElement('span');
  sourceBadge.className = 'text-11 text-muted-foreground flex items-center gap-1';
  if (entry.sourceFile === 'workspace-library') {
    sourceBadge.innerHTML = '<span class="hidden sm:inline">Library</span>';
  } else if (entry.sourceFile) {
    const bibBtn = document.createElement('button');
    bibBtn.type = 'button';
    bibBtn.className =
      'font-mono text-10 text-foreground hover:underline flex items-center gap-1 cursor-pointer bg-muted/60 border border-border/60 px-1.5 py-0.5 rounded-sm';
    bibBtn.textContent = entry.sourceFile;
    bibBtn.title = `Open ${entry.sourceFile}`;
    bibBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const target = resolveBibFileTarget(entry.sourceFile!);
      editorCommandBus.dispatch({
        type: 'workspace:open-file',
        fileId: target.fileId,
        filePath: target.filePath,
      });
    });
    sourceBadge.appendChild(bibBtn);
  }
  header.appendChild(sourceBadge);
  container.appendChild(header);

  // Retraction Callout Alert Box
  if (entry.isRetracted) {
    const alertBox = document.createElement('div');
    alertBox.className =
      'rounded-md bg-destructive/10 border border-destructive/30 p-2.5 my-2 text-xs flex flex-col gap-1 text-destructive';

    const alertHeader = document.createElement('div');
    alertHeader.className = 'flex items-center gap-1.5 font-semibold text-11 tracking-normal text-destructive';
    alertHeader.innerHTML = '<span>Retracted publication</span>';
    alertBox.appendChild(alertHeader);

    const reasonDesc = entry.retractionReason
      ? formatRetractionReason(entry.retractionReason, entry.retractionNature)
      : 'This publication has been formally retracted by the publisher or academic integrity committee.';
    const alertBody = document.createElement('div');
    alertBody.className = 'text-11 text-destructive/90 leading-relaxed font-medium';
    alertBody.textContent = reasonDesc;
    alertBox.appendChild(alertBody);

    if (entry.retractionNoticeUrl && isSafeHttpUrl(entry.retractionNoticeUrl)) {
      const noticeLink = document.createElement('a');
      noticeLink.href = entry.retractionNoticeUrl.trim();
      noticeLink.target = '_blank';
      noticeLink.rel = 'noopener noreferrer';
      noticeLink.className =
        'inline-flex items-center gap-1 text-11 text-destructive underline font-semibold hover:opacity-80 mt-0.5';
      noticeLink.innerHTML = `<span>View official retraction notice</span> ${EXTERNAL_LINK_SVG}`;
      alertBox.appendChild(noticeLink);
    }

    container.appendChild(alertBox);
  }

  // 2. Publication Title
  if (entry.title) {
    const titleEl = document.createElement('div');
    titleEl.className = 'font-semibold text-sm text-foreground line-clamp-2 mb-1.5 leading-snug';
    titleEl.textContent = entry.title;
    container.appendChild(titleEl);
  }

  // 3. Authors
  if (entry.authors && entry.authors.length > 0) {
    const authorEl = document.createElement('div');
    authorEl.className = 'text-xs text-muted-foreground mb-2 line-clamp-2';
    authorEl.textContent = entry.authors.join(', ');
    container.appendChild(authorEl);
  }

  // 4. Metadata Badges (Year, Journal/Venue, DOI)
  const metaRow = document.createElement('div');
  metaRow.className = 'flex flex-wrap items-center gap-2 mb-2.5 text-11 text-muted-foreground';

  if (entry.year) {
    const yearSpan = document.createElement('span');
    yearSpan.className = 'inline-flex items-center gap-1 bg-muted/40 px-1.5 py-0.5 rounded-sm';
    yearSpan.textContent = entry.year;
    metaRow.appendChild(yearSpan);
  }

  const venue = entry.journal || entry.booktitle;
  if (venue) {
    const venueSpan = document.createElement('span');
    venueSpan.className = 'inline-flex items-center gap-1 bg-muted/40 px-1.5 py-0.5 rounded-sm max-w-[200px] truncate';
    venueSpan.title = venue;
    venueSpan.textContent = venue;
    metaRow.appendChild(venueSpan);
  }

  if (entry.doi) {
    const { cleanDoi, href } = buildSafeDoiLink(entry.doi);
    if (cleanDoi) {
      const doiClasses =
        'inline-flex items-center gap-1 font-mono text-11 text-foreground bg-muted/60 border border-border/60 px-1.5 py-0.5 rounded-sm transition-colors';
      if (href) {
        const doiLink = document.createElement('a');
        doiLink.href = href;
        doiLink.target = '_blank';
        doiLink.rel = 'noopener noreferrer';
        doiLink.className = `${doiClasses} hover:underline`;
        doiLink.textContent = cleanDoi;
        metaRow.appendChild(doiLink);
      } else {
        const doiSpan = document.createElement('span');
        doiSpan.className = doiClasses;
        doiSpan.textContent = cleanDoi;
        metaRow.appendChild(doiSpan);
      }
    }
  }

  if (metaRow.children.length > 0) {
    container.appendChild(metaRow);
  }

  // 5. In-Text Citation Preview Box
  const previewBox = document.createElement('div');
  previewBox.className =
    'rounded-md bg-muted/30 border border-border/50 p-2 text-xs flex flex-col gap-1';

  const previewLabel = document.createElement('div');
  previewLabel.className = 'text-10 font-semibold text-muted-foreground tracking-normal';
  previewLabel.textContent = 'Citation preview';
  previewBox.appendChild(previewLabel);

  const previewText = document.createElement('div');
  previewText.className = 'font-serif italic text-foreground text-12 bg-background/50 px-2 py-1 rounded-sm border border-border/30';
  previewText.textContent = inTextPreview;
  previewBox.appendChild(previewText);

  container.appendChild(previewBox);

  // 6. Action Bar: Definition jump
  if (entry.sourceFile && entry.sourceFile !== 'workspace-library') {
    const footerRow = document.createElement('div');
    footerRow.className = 'flex items-center justify-end gap-2 pt-2.5 mt-2.5 border-t border-border/60 text-11';

    const jumpBtn = document.createElement('button');
    jumpBtn.type = 'button';
    jumpBtn.className =
      'inline-flex items-center gap-1 text-primary hover:underline cursor-pointer bg-transparent border-0 p-0 text-11';
    jumpBtn.innerHTML = `<span>Open .bib</span> ${EXTERNAL_LINK_SVG}`;
    jumpBtn.title = `Open ${entry.sourceFile}`;
    jumpBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const target = resolveBibFileTarget(entry.sourceFile!);
      editorCommandBus.dispatch({
        type: 'workspace:open-file',
        fileId: target.fileId,
        filePath: target.filePath,
      });
    });
    footerRow.appendChild(jumpBtn);
    container.appendChild(footerRow);
  }
}

/**
 * Renders warning card with quick actions when citation key cannot be resolved
 */
function renderUnresolvedCard(container: HTMLElement, citeKey: string): void {
  // 1. Header warning
  const header = document.createElement('div');
  header.className = 'flex items-center gap-2 mb-2 pb-1.5 border-b border-border/60';

  const warningBadge = document.createElement('span');
  warningBadge.className =
    'px-1.5 py-0.5 rounded-sm text-10 font-semibold bg-warning/15 text-warning border border-warning/30';
  warningBadge.textContent = 'Not found';
  header.appendChild(warningBadge);

  const keySpan = document.createElement('span');
  keySpan.className = 'font-mono text-11 font-semibold text-foreground';
  keySpan.textContent = `@${citeKey}`;
  header.appendChild(keySpan);

  container.appendChild(header);

  // 2. Explanation text
  const desc = document.createElement('div');
  desc.className = 'text-xs text-muted-foreground mb-3 leading-relaxed';
  desc.innerHTML = `Citation key <strong>@${escapeHtml(
    citeKey
  )}</strong> was not found in the project's <code>.bib</code> files or Library.`;
  container.appendChild(desc);

  // 3. Action row
  const actionRow = document.createElement('div');
  actionRow.className = 'flex items-center justify-between gap-2 pt-2 border-t border-border/60';

  const shortcutHint = document.createElement('span');
  shortcutHint.className = 'text-11 text-muted-foreground';
  shortcutHint.innerHTML = 'Shortcut: <kbd class="px-1.5 py-0.5 rounded-sm bg-muted font-mono text-10 border border-border">Ctrl+Shift+K</kbd>';
  actionRow.appendChild(shortcutHint);

  const openBtn = document.createElement('button');
  openBtn.type = 'button';
  openBtn.className =
    'px-2.5 py-1 rounded-md text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors cursor-pointer';
  openBtn.textContent = 'Open citation picker';
  openBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    editorCommandBus.dispatch({ type: 'dialog:open', dialog: 'citation-picker' });
  });
  actionRow.appendChild(openBtn);

  container.appendChild(actionRow);
}

/**
 * Escapes HTML characters to prevent XSS in dynamic tooltips
 */
function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
