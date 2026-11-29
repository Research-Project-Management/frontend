/**
 * inline-diff.ts
 *
 * CodeMirror 6 Inline Diff & Review Extension (Core Engine Layer).
 * Location: `features/editor/core/engine/extensions/inline-diff.ts`
 *
 * Architecture inspired by Void & Cursor:
 * - When AI proposes an edit, instead of overwriting the document directly,
 *   it creates an interactive DiffZone in CodeMirror 6.
 * - Original text is marked with a red strike-through highlight.
 * - Proposed replacement is shown in an inline preview widget (green diff block).
 * - Floating action header with [Accept (Mod-Enter)] and [Reject (Esc)] buttons.
 * - Only upon Accept is the buffer modified and propagated through Yjs and auto-save.
 */

import {
  Prec,
  StateField,
  StateEffect,
  type Extension,
  type Transaction,
} from '@codemirror/state';
import {
  EditorView,
  Decoration,
  type DecorationSet,
  WidgetType,
  keymap,
} from '@codemirror/view';
import { editorCommandBus } from '@/features/editor/core/bus/command-bus';
import type { DiffProposal } from '@/features/editor/domain/types/ports/editor-engine.port';

export type { DiffProposal };

// ─── STATE EFFECTS ───────────────────────────────────────────────────────────

export const proposeDiffEffect = StateEffect.define<DiffProposal>();
export const acceptDiffEffect = StateEffect.define<string>(); // diffId
export const rejectDiffEffect = StateEffect.define<string>(); // diffId
export const clearDiffEffect = StateEffect.define<void>();

// ─── WIDGET IMPLEMENTATION ───────────────────────────────────────────────────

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
    // Let the widget handle its own mouse and keyboard interactions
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

    // 1. Header Toolbar
    const header = document.createElement('div');
    header.className = 'cm-inline-diff-header';

    const titleBox = document.createElement('div');
    titleBox.className = 'cm-inline-diff-title';

    const titleSpan = document.createElement('span');
    titleSpan.className = 'cm-inline-diff-label';
    titleSpan.textContent = this.proposal.title || 'Proposed Edit';
    titleSpan.title = this.proposal.title || 'Proposed Edit';
    titleBox.appendChild(titleSpan);

    const actions = document.createElement('div');
    actions.className = 'cm-inline-diff-actions';

    // Accept Button (reads live diffProposalField state on click to avoid stale offsets)
    const acceptBtn = document.createElement('button');
    acceptBtn.type = 'button';
    acceptBtn.className = 'cm-diff-btn cm-diff-btn-accept';
    acceptBtn.title = 'Accept suggestion (Tab or ⌘⏎)';
    acceptBtn.textContent = 'Accept';
    acceptBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      executeAcceptDiff(view, this.proposal.id);
    };

    // Reject Button
    const rejectBtn = document.createElement('button');
    rejectBtn.type = 'button';
    rejectBtn.className = 'cm-diff-btn cm-diff-btn-reject';
    rejectBtn.title = 'Reject suggestion (Esc)';
    rejectBtn.textContent = 'Reject';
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

    // 2. Diff Body (Green Insertion Preview) - ONLY when there is replacement text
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

// ─── EXECUTION HELPERS ────────────────────────────────────────────────────────

export function executeAcceptDiff(view: EditorView, proposalOrId?: DiffProposal | string): boolean {
  if (view.state.readOnly) {
    return false;
  }

  const liveProposal = view.state.field(diffProposalField, false)?.proposal;
  const expectedId =
    typeof proposalOrId === 'string' ? proposalOrId : proposalOrId?.id;
  if (!liveProposal || (expectedId && liveProposal.id !== expectedId)) {
    return false;
  }

  const docLen = view.state.doc.length;
  const from = Math.max(0, Math.min(liveProposal.from, docLen));
  const to = Math.max(from, Math.min(liveProposal.to, docLen));
  const resolvedProposal: DiffProposal = {
    ...liveProposal,
    from,
    to,
  };

  // Apply changes to document and clear diff zone atomically
  view.dispatch({
    changes: {
      from,
      to,
      insert: resolvedProposal.replacementText,
    },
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
  const currentId =
    proposalId || view.state.field(diffProposalField, false)?.proposal?.id || '';
  view.dispatch({
    effects: [rejectDiffEffect.of(currentId)],
    userEvent: 'ai.reject-diff',
  });

  editorCommandBus.dispatch({
    type: 'ai:diff-resolved',
    action: 'reject',
    proposalId: currentId,
  });

  view.focus();
}

// ─── STATE FIELD ─────────────────────────────────────────────────────────────

export const diffProposalField = StateField.define<{
  proposal: DiffProposal | null;
  decorations: DecorationSet;
}>({
  create() {
    return { proposal: null, decorations: Decoration.none };
  },

  update(state, tr: Transaction) {
    let currentProposal = state.proposal;

    for (const effect of tr.effects) {
      if (effect.is(proposeDiffEffect)) {
        currentProposal = effect.value;
      } else if (effect.is(acceptDiffEffect) || effect.is(rejectDiffEffect) || effect.is(clearDiffEffect)) {
        currentProposal = null;
      }
    }

    if (!currentProposal) {
      return { proposal: null, decorations: Decoration.none };
    }

    // Map positions if document was modified while proposal was pending
    const docLen = tr.newDoc.length;
    const rawFrom = tr.changes.mapPos(currentProposal.from, 1);
    const rawTo = tr.changes.mapPos(currentProposal.to, -1);
    const from = Math.max(0, Math.min(rawFrom, docLen));
    const to = Math.max(from, Math.min(rawTo, docLen));

    const updatedProposal: DiffProposal = {
      ...currentProposal,
      from,
      to,
    };

    // Build decorations: Red mark for original text + Green widget for replacement
    const decos = [];

    // Red highlight for removed/original text if range > 0
    if (to > from) {
      decos.push(
        Decoration.mark({
          class: 'cm-diff-removed-range',
        }).range(from, to)
      );
    }

    // Widget displaying replacement and Accept/Reject buttons
    decos.push(
      Decoration.widget({
        widget: new InlineDiffWidget(updatedProposal),
        side: 1,
        block: true,
      }).range(to)
    );

    return {
      proposal: updatedProposal,
      decorations: Decoration.set(decos, true),
    };
  },

  provide: (f) => EditorView.decorations.from(f, (val) => val.decorations),
});

// ─── KEYBINDINGS ─────────────────────────────────────────────────────────────

const inlineDiffKeymap = keymap.of([
  {
    key: 'Tab',
    run(view: EditorView) {
      const current = view.state.field(diffProposalField, false);
      if (current?.proposal) {
        executeAcceptDiff(view, current.proposal);
        return true;
      }
      return false;
    },
  },
  {
    key: 'Mod-Enter',
    run(view: EditorView) {
      const current = view.state.field(diffProposalField, false);
      if (current?.proposal) {
        executeAcceptDiff(view, current.proposal);
        return true;
      }
      return false;
    },
  },
  {
    key: 'Escape',
    run(view: EditorView) {
      const current = view.state.field(diffProposalField, false);
      if (current?.proposal) {
        executeRejectDiff(view, current.proposal.id);
        return true;
      }
      return false;
    },
  },
]);

// ─── THEME STYLES ────────────────────────────────────────────────────────────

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
    border: '1px solid var(--border)',
    backgroundColor: 'var(--card)',
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05), 0 1px 2px rgba(0, 0, 0, 0.03)',
    overflow: 'hidden',
    fontSize: '12px',
    fontFamily: 'var(--font-mono, ui-monospace, monospace)',
    width: '100%',
    maxWidth: '100%',
  },

  '.cm-inline-diff-widget.cm-inline-diff-widget--pill': {
    width: 'fit-content',
    maxWidth: 'calc(100% - 16px)',
    border: '1px solid var(--border)',
    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.06), 0 1px 2px rgba(0, 0, 0, 0.04)',
  },

  '.cm-inline-diff-header': {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '12px',
    padding: '4px 8px',
    backgroundColor: 'var(--card)',
    fontFamily: 'var(--font-sans, system-ui, sans-serif)',
  },

  '.cm-inline-diff-widget:not(.cm-inline-diff-widget--pill) .cm-inline-diff-header': {
    borderBottom: '1px solid var(--border)',
    backgroundColor: 'color-mix(in srgb, var(--muted) 40%, var(--card))',
  },

  '.cm-inline-diff-title': {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    minWidth: '0',
    flex: '1',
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

  '.cm-inline-diff-icon': {
    color: 'var(--ai)',
    flexShrink: '0',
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
    transition: 'all 0.15s ease',
    lineHeight: '1',
    userSelect: 'none',
  },

  '.cm-diff-btn-accept': {
    color: 'var(--foreground)',
    borderColor: 'var(--border)',
  },
  '.cm-diff-btn-accept:hover': {
    backgroundColor: 'var(--muted)',
    borderColor: 'var(--foreground)',
  },

  '.cm-diff-btn-reject': {
    color: 'var(--muted-foreground)',
    borderColor: 'var(--border)',
  },
  '.cm-diff-btn-reject:hover': {
    backgroundColor: 'color-mix(in srgb, var(--destructive) 8%, transparent)',
    color: 'var(--destructive)',
    borderColor: 'color-mix(in srgb, var(--destructive) 30%, transparent)',
  },

  '.cm-inline-diff-body': {
    padding: '6px 12px',
    backgroundColor: 'color-mix(in srgb, var(--muted) 35%, transparent)',
    borderLeft: '2px solid var(--border)',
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

/**
 * Creates the CodeMirror 6 Inline Diff Extension
 */
export function createInlineDiffExtension(): Extension[] {
  return [diffProposalField, Prec.highest(inlineDiffKeymap), inlineDiffTheme];
}
