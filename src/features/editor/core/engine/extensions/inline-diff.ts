/**
 * inline-diff.ts
 *
 * CodeMirror 6 Inline Diff & Review Extension (Core Engine Layer).
 */

import {
  Prec,
  StateField,
  StateEffect,
  type Extension,
  type Text,
  type Transaction,
} from '@codemirror/state';
import {
  EditorView,
  Decoration,
  type DecorationSet,
  WidgetType,
  keymap,
} from '@codemirror/view';
import { toast } from 'sonner';
import { editorCommandBus } from '@/features/editor/core/bus/command-bus';
import { captureAnchorContext } from '@/features/editor/domain/document/anchor-resolution';
import {
  isSpanInVerbatimRegion,
  LATEX_VERBATIM_ENVS,
  stripLineComment,
} from '@/features/editor/domain/latex/latex-scanner';
import type { DiffProposal } from '@/features/editor/domain/types/ports/editor-engine.port';

export type { DiffProposal };

export interface DiffProposalWithContext extends DiffProposal {
  readonly contextPrefix?: string;
  readonly contextSuffix?: string;
}

export interface InlineDiffContextGuard {
  readonly contextPrefix: string;
  readonly contextSuffix: string;
  readonly insideVerbatim: boolean;
}

export const proposeDiffEffect = StateEffect.define<DiffProposalWithContext>();
export const acceptDiffEffect = StateEffect.define<string>();
export const rejectDiffEffect = StateEffect.define<string>();
export const clearDiffEffect = StateEffect.define<void>();

class InlineDiffWidget extends WidgetType {
  constructor(private readonly proposal: DiffProposal) {
    super();
  }

  override eq(other: InlineDiffWidget): boolean {
    return (
      this.proposal.id === other.proposal.id &&
      this.proposal.replacementText === other.proposal.replacementText &&
      this.proposal.from === other.proposal.from &&
      this.proposal.to === other.proposal.to &&
      this.proposal.title === other.proposal.title
    );
  }

  override ignoreEvent(_event: Event): boolean {
    return true;
  }

  toDOM(view: EditorView): HTMLElement {
    const wrap = document.createElement('div');
    const hasReplacement = Boolean(
      this.proposal.replacementText && this.proposal.replacementText.length > 0,
    );
    wrap.className = hasReplacement
      ? 'cm-inline-diff-widget'
      : 'cm-inline-diff-widget cm-inline-diff-widget--pill';

    const header = document.createElement('div');
    header.className = 'cm-inline-diff-header';

    const titleBox = document.createElement('div');
    titleBox.className = 'cm-inline-diff-title';

    const badgeSpan = document.createElement('span');
    badgeSpan.className = 'cm-inline-diff-badge';
    badgeSpan.textContent = 'AI Proposal';
    titleBox.appendChild(badgeSpan);

    const titleSpan = document.createElement('span');
    titleSpan.className = 'cm-inline-diff-label';
    titleSpan.textContent = this.proposal.title || 'Proposed Edit';
    titleBox.appendChild(titleSpan);

    const actions = document.createElement('div');
    actions.className = 'cm-inline-diff-actions';

    const acceptBtn = document.createElement('button');
    acceptBtn.type = 'button';
    acceptBtn.className = 'cm-diff-btn cm-diff-btn-accept';
    acceptBtn.setAttribute('aria-label', 'Accept suggestion (Tab or Cmd+Enter)');
    acceptBtn.title = 'Accept suggestion (Tab or Cmd+Enter)';
    acceptBtn.textContent = 'Accept [Tab]';
    acceptBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      executeAcceptDiff(view, this.proposal.id);
    };

    const rejectBtn = document.createElement('button');
    rejectBtn.type = 'button';
    rejectBtn.className = 'cm-diff-btn cm-diff-btn-reject';
    rejectBtn.setAttribute('aria-label', 'Reject suggestion (Esc)');
    rejectBtn.title = 'Reject suggestion (Esc)';
    rejectBtn.textContent = 'Reject [Esc]';
    rejectBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      executeRejectDiff(view, this.proposal.id);
    };

    actions.appendChild(acceptBtn);
    actions.appendChild(rejectBtn);
    header.appendChild(titleBox);
    header.appendChild(actions);
    wrap.appendChild(header);

    if (hasReplacement) {
      const body = document.createElement('div');
      body.className = 'cm-inline-diff-body';
      const codePre = document.createElement('pre');
      codePre.className = 'cm-inline-diff-code';
      codePre.textContent = this.proposal.replacementText;
      body.appendChild(codePre);
      wrap.appendChild(body);
    }

    return wrap;
  }
}

function normalizeLf(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

function normalizeTrim(text: string): string {
  return normalizeLf(text)
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .trim();
}

const VERBATIM_ENV_TAG_RE = /\\(begin|end)\s*\{([^}]+)\}/g;

/**
 * Checks verbatim enclosure locally via CodeMirror's B-tree lines (`O(log L + W)`)
 * instead of allocating `doc.toString()` (`O(N)`) on large documents.
 */
function isDocSpanInVerbatimRegion(doc: Text, from: number, to: number): boolean {
  if (doc.length === 0) return false;
  const safeFrom = Math.max(0, Math.min(from, doc.length));
  const safeTo = Math.max(safeFrom, Math.min(to, doc.length));
  const startLineNum = doc.lineAt(safeFrom).number;
  const endLineNum = doc.lineAt(safeTo).number;

  const winStartLineNum = Math.max(1, startLineNum - 300);
  const winEndLineNum = Math.min(doc.lines, endLineNum + 40);
  const winStartOffset = doc.line(winStartLineNum).from;
  const winEndOffset = doc.line(winEndLineNum).to;
  const localSlice = doc.sliceString(winStartOffset, winEndOffset);

  if (isSpanInVerbatimRegion(localSlice, safeFrom - winStartOffset, safeTo - winStartOffset)) {
    return true;
  }
  if (winStartLineNum === 1) return false;

  // Guard against multi-hundred-line verbatim blocks opened above `winStartLineNum`
  const lookbackStart = Math.max(1, winStartLineNum - 2500);
  const iter = doc.iterLines(lookbackStart, winStartLineNum);
  let activeVerbatimEnv: string | null = null;
  while (!iter.next().done) {
    const lineText = iter.value;
    if (!lineText.includes('\\')) continue;
    const clean = stripLineComment(lineText);
    VERBATIM_ENV_TAG_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = VERBATIM_ENV_TAG_RE.exec(clean)) !== null) {
      const env = m[2]!.trim();
      if (!LATEX_VERBATIM_ENVS.has(env)) continue;
      if (m[1] === 'begin' && !activeVerbatimEnv) activeVerbatimEnv = env;
      else if (m[1] === 'end' && activeVerbatimEnv === env) activeVerbatimEnv = null;
    }
  }
  if (!activeVerbatimEnv) return false;

  // Verify it wasn't closed inside `[winStartOffset, safeFrom]`
  const closeTag = `\\end{${activeVerbatimEnv}}`;
  const beforeTarget = localSlice.slice(0, safeFrom - winStartOffset);
  return !beforeTarget.includes(closeTag);
}

function buildContextGuard(
  doc: Text,
  from: number,
  to: number,
  proposal: DiffProposalWithContext,
): InlineDiffContextGuard {
  const captured = captureAnchorContext(doc, from, to);
  return {
    contextPrefix: proposal.contextPrefix ?? captured.contextPrefix,
    contextSuffix: proposal.contextSuffix ?? captured.contextSuffix,
    insideVerbatim: isDocSpanInVerbatimRegion(doc, from, to),
  };
}

function isPureInsertionContextValid(
  doc: Text,
  pos: number,
  guard: InlineDiffContextGuard | null | undefined,
): boolean {
  if (!guard) return true;
  const live = captureAnchorContext(doc, pos, pos);
  return (
    normalizeLf(live.contextPrefix) === normalizeLf(guard.contextPrefix) &&
    normalizeLf(live.contextSuffix) === normalizeLf(guard.contextSuffix)
  );
}

function isProposalSliceValid(
  doc: Text,
  from: number,
  to: number,
  expectedOriginal: string,
  guard: InlineDiffContextGuard | null | undefined,
): boolean {
  if (from === to && expectedOriginal.length === 0) {
    return isPureInsertionContextValid(doc, from, guard);
  }
  const currentSlice = doc.sliceString(from, to);
  const inVerbatim = guard?.insideVerbatim ?? isDocSpanInVerbatimRegion(doc, from, to);
  if (inVerbatim) {
    return normalizeLf(currentSlice) === normalizeLf(expectedOriginal);
  }
  return (
    currentSlice === expectedOriginal ||
    normalizeTrim(currentSlice) === normalizeTrim(expectedOriginal)
  );
}

function didTransactionMutateProposal(
  tr: Transaction,
  oldFrom: number,
  oldTo: number,
  newFrom: number,
  expectedOriginal: string,
  guard: InlineDiffContextGuard | null | undefined,
): boolean {
  let overlapped = false;
  tr.changes.iterChangedRanges((fromA, toA) => {
    if (oldFrom < oldTo) {
      if ((fromA < oldTo && toA > oldFrom) || (fromA > oldFrom && fromA < oldTo)) {
        overlapped = true;
      }
    } else if (fromA < oldFrom && toA > oldFrom) {
      overlapped = true;
    }
  });
  if (overlapped) return true;
  if (oldFrom === oldTo && expectedOriginal.length === 0) {
    return !isPureInsertionContextValid(tr.newDoc, newFrom, guard);
  }
  return false;
}

export function executeAcceptDiff(view: EditorView, proposalOrId?: DiffProposal | string): boolean {
  if (view.state.readOnly) return false;

  const fieldState = view.state.field(diffProposalField, false);
  const liveProposal = fieldState?.proposal;
  const expectedId = typeof proposalOrId === 'string' ? proposalOrId : proposalOrId?.id;
  if (!liveProposal || (expectedId && liveProposal.id !== expectedId)) return false;

  const docLen = view.state.doc.length;
  const from = Math.max(0, Math.min(liveProposal.from, docLen));
  const to = Math.max(from, Math.min(liveProposal.to, docLen));
  const expectedOriginal = liveProposal.originalText ?? '';

  if (!isProposalSliceValid(view.state.doc, from, to, expectedOriginal, fieldState?.contextGuard)) {
    view.dispatch({ effects: [clearDiffEffect.of()], userEvent: 'ai.stale-diff-cleared' });
    toast.error('Target lines were modified by a collaborator', { id: 'ai-inline-diff-stale' });
    editorCommandBus.dispatch({
      type: 'ai:diff-resolved',
      action: 'reject',
      proposalId: liveProposal.id,
    });
    return false;
  }

  const resolvedProposal: DiffProposal = { ...liveProposal, from, to };
  view.dispatch({
    changes: { from, to, insert: resolvedProposal.replacementText },
    effects: [acceptDiffEffect.of(resolvedProposal.id)],
    userEvent: 'ai.accept-diff',
  });
  editorCommandBus.dispatch({
    type: 'ai:diff-resolved',
    action: 'accept',
    proposalId: resolvedProposal.id,
    proposal: resolvedProposal,
  });
  view.focus();
  return true;
}

export function executeRejectDiff(view: EditorView, proposalId?: string) {
  const currentId = proposalId || view.state.field(diffProposalField, false)?.proposal?.id || '';
  view.dispatch({ effects: [rejectDiffEffect.of(currentId)], userEvent: 'ai.reject-diff' });
  editorCommandBus.dispatch({ type: 'ai:diff-resolved', action: 'reject', proposalId: currentId });
  view.focus();
}

const EMPTY_DIFF_STATE = {
  proposal: null as DiffProposal | null,
  decorations: Decoration.none,
  contextGuard: null as InlineDiffContextGuard | null,
};

export const diffProposalField = StateField.define<{
  proposal: DiffProposal | null;
  decorations: DecorationSet;
  contextGuard?: InlineDiffContextGuard | null;
}>({
  create() {
    return EMPTY_DIFF_STATE;
  },

  update(state, tr: Transaction) {
    let hasProposalEffect = false;
    let currentProposal: DiffProposalWithContext | null = state.proposal;
    let contextGuard: InlineDiffContextGuard | null = state.contextGuard ?? null;
    let proposedInThisTr = false;

    for (const effect of tr.effects) {
      if (effect.is(proposeDiffEffect)) {
        currentProposal = effect.value;
        proposedInThisTr = true;
        hasProposalEffect = true;
      } else if (
        effect.is(acceptDiffEffect) ||
        effect.is(rejectDiffEffect) ||
        effect.is(clearDiffEffect)
      ) {
        currentProposal = null;
        contextGuard = null;
        hasProposalEffect = true;
      }
    }

    if (!tr.docChanged && !hasProposalEffect) return state;
    if (!currentProposal) {
      return state.proposal === null ? state : EMPTY_DIFF_STATE;
    }

    const docLen = tr.newDoc.length;
    let from: number;
    let to: number;

    if (proposedInThisTr) {
      from = Math.max(0, Math.min(currentProposal.from, docLen));
      to = Math.max(from, Math.min(currentProposal.to, docLen));
      contextGuard = buildContextGuard(tr.newDoc, from, to, currentProposal);
    } else {
      const oldFrom = Math.max(0, Math.min(currentProposal.from, tr.startState.doc.length));
      const oldTo = Math.max(oldFrom, Math.min(currentProposal.to, tr.startState.doc.length));
      const rawFrom = tr.changes.mapPos(oldFrom, 1);
      const rawTo = oldFrom === oldTo ? rawFrom : tr.changes.mapPos(oldTo, -1);
      from = Math.max(0, Math.min(rawFrom, docLen));
      to = Math.max(from, Math.min(rawTo, docLen));

      if (
        tr.docChanged &&
        didTransactionMutateProposal(
          tr,
          oldFrom,
          oldTo,
          from,
          currentProposal.originalText ?? '',
          contextGuard,
        )
      ) {
        return EMPTY_DIFF_STATE;
      }

      if (from === currentProposal.from && to === currentProposal.to) {
        const mapped = state.decorations.map(tr.changes);
        return mapped === state.decorations ? state : { ...state, decorations: mapped };
      }
    }

    const updatedProposal: DiffProposal = { ...currentProposal, from, to };
    const decos = [];
    if (to > from) {
      decos.push(Decoration.mark({ class: 'cm-diff-removed-range' }).range(from, to));
    }
    decos.push(
      Decoration.widget({
        widget: new InlineDiffWidget(updatedProposal),
        side: 1,
        block: true,
      }).range(to),
    );

    return { proposal: updatedProposal, decorations: Decoration.set(decos, true), contextGuard };
  },

  provide: (f) => EditorView.decorations.from(f, (val) => val.decorations),
});

const acceptActiveProposal = (view: EditorView): boolean => {
  const current = view.state.field(diffProposalField, false);
  if (!current?.proposal) return false;
  executeAcceptDiff(view, current.proposal);
  return true;
};

const inlineDiffKeymap = keymap.of([
  { key: 'Tab', run: acceptActiveProposal },
  { key: 'Mod-Enter', run: acceptActiveProposal },
  {
    key: 'Escape',
    run(view: EditorView) {
      const current = view.state.field(diffProposalField, false);
      if (!current?.proposal) return false;
      executeRejectDiff(view, current.proposal.id);
      return true;
    },
  },
]);

const inlineDiffTheme = EditorView.baseTheme({
  '.cm-diff-removed-range': {
    backgroundColor: 'color-mix(in srgb, var(--destructive) 10%, transparent)',
    color: 'color-mix(in srgb, var(--destructive) 90%, var(--foreground))',
    textDecoration: 'line-through',
    textDecorationColor: 'color-mix(in srgb, var(--destructive) 40%, transparent)',
    textDecorationThickness: '1px',
    borderRadius: '2px',
    padding: '0 2px',
  },
  '.cm-inline-diff-widget': {
    margin: '4px 0 6px 0',
    borderRadius: '6px',
    border: '1px solid var(--ai-border, var(--border))',
    backgroundColor: 'var(--canvas, var(--card))',
    boxShadow: 'none',
    overflow: 'hidden',
    fontSize: '12px',
    fontFamily: 'var(--font-mono, ui-monospace, monospace)',
    width: '100%',
    maxWidth: '100%',
  },
  '.cm-inline-diff-widget.cm-inline-diff-widget--pill': {
    width: 'fit-content',
    maxWidth: 'calc(100% - 16px)',
    border: '1px solid var(--ai-border, var(--border))',
    boxShadow: 'none',
  },
  '.cm-inline-diff-header': {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '12px',
    padding: '4px 8px',
    backgroundColor: 'var(--ai-subtle)',
    fontFamily: 'var(--font-sans, system-ui, sans-serif)',
  },
  '.cm-inline-diff-widget:not(.cm-inline-diff-widget--pill) .cm-inline-diff-header': {
    borderBottom: '1px solid var(--ai-border, var(--border))',
    backgroundColor: 'var(--ai-subtle)',
  },
  '.cm-inline-diff-title': {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    minWidth: '0',
    flex: '1',
  },
  '.cm-inline-diff-badge': {
    display: 'inline-flex',
    alignItems: 'center',
    height: '18px',
    padding: '0 6px',
    borderRadius: '4px',
    backgroundColor: 'color-mix(in srgb, var(--ai) 14%, transparent)',
    border: '1px solid var(--ai-border, var(--border))',
    color: 'var(--ai)',
    fontSize: '10px',
    fontWeight: '600',
    flexShrink: '0',
  },
  '.cm-inline-diff-label': {
    maxWidth: '460px',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    color: 'var(--foreground)',
    fontWeight: '500',
    fontSize: '11px',
    letterSpacing: '-0.01em',
  },
  '.cm-inline-diff-actions': {
    display: 'flex',
    alignItems: 'center',
    gap: '5px',
    flexShrink: '0',
  },
  '.cm-diff-btn': {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '5px',
    height: '22px',
    padding: '0 8px',
    borderRadius: '4px',
    fontSize: '11px',
    fontWeight: '500',
    fontFamily: 'var(--font-sans, system-ui, sans-serif)',
    cursor: 'pointer',
    border: '1px solid var(--border)',
    backgroundColor: 'transparent',
    transition: 'none',
    lineHeight: '1',
    userSelect: 'none',
  },
  '.cm-diff-btn-accept': {
    backgroundColor: 'var(--ai)',
    color: 'var(--ai-foreground)',
    borderColor: 'var(--ai)',
  },
  '.cm-diff-btn-accept:hover': {
    backgroundColor: 'var(--ai-hover)',
    borderColor: 'var(--ai-hover)',
  },
  '.cm-diff-btn-reject': {
    backgroundColor: 'var(--canvas, var(--background))',
    color: 'var(--muted-foreground)',
    borderColor: 'var(--border)',
  },
  '.cm-diff-btn-reject:hover': {
    backgroundColor: 'color-mix(in srgb, var(--destructive) 8%, var(--canvas, transparent))',
    color: 'var(--destructive)',
    borderColor: 'color-mix(in srgb, var(--destructive) 30%, transparent)',
  },
  '.cm-inline-diff-body': {
    padding: '6px 12px',
    backgroundColor: 'color-mix(in srgb, var(--success) 8%, var(--canvas, transparent))',
  },
  '.cm-inline-diff-code': {
    margin: '0',
    whiteSpace: 'pre-wrap',
    wordBreak: 'normal',
    overflowWrap: 'anywhere',
    color: 'var(--foreground)',
    fontSize: '12px',
    lineHeight: '1.54',
  },
});

export function createInlineDiffExtension(): Extension[] {
  return [diffProposalField, Prec.highest(inlineDiffKeymap), inlineDiffTheme];
}
