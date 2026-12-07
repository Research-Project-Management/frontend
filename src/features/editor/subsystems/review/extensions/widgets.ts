import { EditorView, GutterMarker, WidgetType } from '@codemirror/view';
import type { PageSuggestion } from '@/features/editor/domain/types/suggestion.types';
import { editorCommandBus } from '@/features/editor/core/bus/command-bus';
import { resolveCurrentSessionCapability } from '@/features/editor/core/store/editor.store';
import { isEffectiveSessionReadOnly } from '@/features/editor/domain/permissions/editing-capability.policy';
import {
  formatReviewDate,
  getAuthorColor,
  timeAgo,
} from '@/features/editor/domain/collaboration/author-display';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export class CleanReplaceWidget extends WidgetType {
  constructor(private readonly text: string) {
    super();
  }

  override eq(other: CleanReplaceWidget): boolean {
    return this.text === other.text;
  }

  override toDOM(): HTMLElement {
    const span = document.createElement('span');
    span.className = 'cm-track-clean-replace';
    span.textContent = this.text;
    return span;
  }
}

export class CommentGutterMarker extends GutterMarker {
  constructor(
    private readonly count: number,
    private readonly firstCommentId: string,
    private readonly line: number,
  ) {
    super();
  }

  override eq(other: GutterMarker): boolean {
    return (
      other instanceof CommentGutterMarker &&
      this.count === other.count &&
      this.firstCommentId === other.firstCommentId &&
      this.line === other.line
    );
  }

  override toDOM(): HTMLElement {
    const el = document.createElement('div');
    el.className = 'cm-review-gutter-marker';
    el.title = `${this.count} comment${this.count > 1 ? 's' : ''} on line ${this.line} (click to view)`;
    el.innerHTML = `
      <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" class="text-warning">
        <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>
      </svg>
      ${this.count > 1 ? `<span class="cm-review-gutter-count">${this.count}</span>` : ''}
    `;

    el.onclick = (e) => {
      e.stopPropagation();
      e.preventDefault();
      editorCommandBus.dispatch({
        type: 'sidebar:open-panel',
        panel: 'Review',
        commentId: this.firstCommentId,
      });
      editorCommandBus.dispatch({
        type: 'review:navigate-to-comment',
        commentId: this.firstCommentId,
        line: this.line,
      });
    };

    return el;
  }
}

export class SuggestionGutterMarker extends GutterMarker {
  constructor(
    private readonly count: number,
    private readonly firstSuggestionId: string,
    private readonly line: number,
    private readonly hasInsert: boolean,
    private readonly hasDelete: boolean,
  ) {
    super();
  }

  override eq(other: GutterMarker): boolean {
    return (
      other instanceof SuggestionGutterMarker &&
      this.count === other.count &&
      this.firstSuggestionId === other.firstSuggestionId &&
      this.line === other.line &&
      this.hasInsert === other.hasInsert &&
      this.hasDelete === other.hasDelete
    );
  }

  override toDOM(): HTMLElement {
    const el = document.createElement('div');
    el.className = 'cm-review-gutter-marker cm-review-gutter-suggestion-marker';
    el.title = `${this.count} pending change${this.count > 1 ? 's' : ''} on line ${this.line} (click to review)`;

    const colorClass =
      this.hasInsert && this.hasDelete
        ? 'text-primary'
        : this.hasInsert
          ? 'text-success'
          : 'text-destructive';

    el.innerHTML = `
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="${colorClass}">
        ${
          this.hasInsert && this.hasDelete
            ? '<circle cx="12" cy="12" r="5" fill="currentColor"/>'
            : this.hasInsert
              ? '<path d="M12 5v14M5 12h14"/>'
              : '<path d="M5 12h14"/>'
        }
      </svg>
      ${this.count > 1 ? `<span class="cm-review-gutter-count">${this.count}</span>` : ''}
    `;

    el.onclick = (e) => {
      e.stopPropagation();
      e.preventDefault();
      editorCommandBus.dispatch({
        type: 'sidebar:open-panel',
        panel: 'Review',
        suggestionId: this.firstSuggestionId,
      });
      editorCommandBus.dispatch({
        type: 'review:navigate-to-change',
        suggestionId: this.firstSuggestionId,
        line: this.line,
      });
    };

    return el;
  }
}

export class CombinedReviewGutterMarker extends GutterMarker {
  constructor(
    private readonly commentCount: number,
    private readonly suggestionCount: number,
    private readonly firstCommentId: string,
    private readonly firstSuggestionId: string,
    private readonly line: number,
  ) {
    super();
  }

  override eq(other: GutterMarker): boolean {
    return (
      other instanceof CombinedReviewGutterMarker &&
      this.commentCount === other.commentCount &&
      this.suggestionCount === other.suggestionCount &&
      this.firstCommentId === other.firstCommentId &&
      this.firstSuggestionId === other.firstSuggestionId &&
      this.line === other.line
    );
  }

  override toDOM(): HTMLElement {
    const el = document.createElement('div');
    el.className = 'cm-review-gutter-marker';
    const commentLabel = `${this.commentCount} comment${this.commentCount === 1 ? '' : 's'}`;
    const changeLabel = `${this.suggestionCount} change${this.suggestionCount === 1 ? '' : 's'}`;
    el.title = `${commentLabel}, ${changeLabel} on line ${this.line}`;
    el.innerHTML = `
      <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" class="text-warning">
        <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>
      </svg>
      <span class="cm-review-gutter-count">${this.commentCount + this.suggestionCount}</span>
    `;

    el.onclick = (e) => {
      e.stopPropagation();
      e.preventDefault();
      editorCommandBus.dispatch({
        type: 'sidebar:open-panel',
        panel: 'Review',
        commentId: this.firstCommentId,
        suggestionId: this.firstSuggestionId,
      });
    };

    return el;
  }
}

export function createSuggestionTooltipView(s: PageSuggestion): {
  dom: HTMLElement;
  destroy: () => void;
} {
  let unsubRollback: (() => void) | null = null;
  const dom = createSuggestionTooltipDom(s, (unsub) => {
    unsubRollback?.();
    unsubRollback = unsub;
  });
  return {
    dom,
    destroy: () => {
      unsubRollback?.();
      unsubRollback = null;
    },
  };
}

export function createSuggestionTooltipDom(
  s: PageSuggestion,
  registerUnsubscribe?: (unsub: () => void) => void,
): HTMLElement {
  const dom = document.createElement('div');
  dom.className = 'cm-track-tooltip';
  dom.setAttribute('data-testid', 'inline-suggestion-tooltip');

  const author = s.author?.name || 'Collaborator';
  const authorInitials = author.slice(0, 2).toUpperCase();
  const authorColor = getAuthorColor(s.author?.id || s.authorId || author);
  const timeDisplay = timeAgo(s.createdAt) || formatReviewDate(s.createdAt) || 'just now';

  const typeLabel = s.type === 'insert' ? 'Added' : s.type === 'delete' ? 'Deleted' : 'Replaced';
  const typeBadgeColor =
    s.type === 'insert'
      ? 'bg-success/15 text-success border border-success/30'
      : s.type === 'delete'
        ? 'bg-destructive/15 text-destructive border border-destructive/30'
        : 'bg-warning/15 text-warning border border-warning/30';

  let diffPreviewHtml = '';
  if (s.originalText && s.type !== 'insert') {
    diffPreviewHtml += `<div class="cm-track-diff-del">- ${escapeHtml(s.originalText)}</div>`;
  }
  if (s.suggestedText && s.type !== 'delete') {
    diffPreviewHtml += `<div class="cm-track-diff-ins">+ ${escapeHtml(s.suggestedText)}</div>`;
  }

  const descHtml = s.description
    ? `<div class="cm-track-desc">&ldquo;${escapeHtml(s.description)}&rdquo;</div>`
    : '';

  const isReadOnly = isEffectiveSessionReadOnly(resolveCurrentSessionCapability());
  const actionsHtml = isReadOnly
    ? ''
    : `
    <div class="cm-track-actions">
      <button
        type="button"
        class="cm-track-btn cm-track-btn-reject"
        data-testid="inline-reject-btn"
        title="Reject change"
        aria-label="Reject change"
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <line x1="18" y1="6" x2="6" y2="18"/>
          <line x1="6" y1="6" x2="18" y2="18"/>
        </svg>
        <span>Reject</span>
      </button>
      <button
        type="button"
        class="cm-track-btn cm-track-btn-accept"
        data-testid="inline-accept-btn"
        title="Accept change"
        aria-label="Accept change"
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <polyline points="20 6 9 17 4 12"/>
        </svg>
        <span>Accept</span>
      </button>
    </div>`;

  dom.innerHTML = `
    <div class="cm-track-header">
      <div class="cm-track-author-info">
        <div class="cm-track-avatar" style="background-color: ${authorColor}">
          ${escapeHtml(authorInitials)}
        </div>
        <div class="cm-track-author-details">
          <span class="cm-track-author-name">${escapeHtml(author)}</span>
          <span class="cm-track-time">${escapeHtml(timeDisplay)}</span>
        </div>
      </div>
      <span class="cm-track-type-badge ${typeBadgeColor}">${typeLabel}</span>
    </div>

    ${diffPreviewHtml ? `<div class="cm-track-diff-preview">${diffPreviewHtml}</div>` : ''}
    ${descHtml}
    ${actionsHtml}
  `;

  const acceptBtn = dom.querySelector<HTMLButtonElement>('.cm-track-btn-accept');
  const rejectBtn = dom.querySelector<HTMLButtonElement>('.cm-track-btn-reject');

  let activeUnsub: (() => void) | null = null;
  const clearSubscription = () => {
    activeUnsub?.();
    activeUnsub = null;
  };

  const lockActionButtons = () => {
    if (acceptBtn) acceptBtn.disabled = true;
    if (rejectBtn) rejectBtn.disabled = true;
  };

  const unlockActionButtons = () => {
    if (acceptBtn) {
      acceptBtn.disabled = false;
      acceptBtn.removeAttribute('aria-busy');
    }
    if (rejectBtn) {
      rejectBtn.disabled = false;
      rejectBtn.removeAttribute('aria-busy');
    }
  };

  const dispatchSuggestionAction = (
    type: 'review:accept-suggestion' | 'review:reject-suggestion',
    btn: HTMLButtonElement,
  ) => {
    lockActionButtons();
    btn.setAttribute('aria-busy', 'true');
    clearSubscription();
    activeUnsub = editorCommandBus.subscribe('editor:review-event', (cmd) => {
      const suggestionId =
        cmd.payload &&
        typeof cmd.payload === 'object' &&
        'suggestionId' in cmd.payload &&
        typeof cmd.payload.suggestionId === 'string'
          ? cmd.payload.suggestionId
          : undefined;
      if (suggestionId && suggestionId !== s.id) return;
      if (cmd.event === 'suggestion:rollback') {
        clearSubscription();
        unlockActionButtons();
      } else if (
        cmd.event === 'suggestion:accepted' ||
        cmd.event === 'suggestion:rejected'
      ) {
        clearSubscription();
      }
    });
    registerUnsubscribe?.(clearSubscription);
    try {
      editorCommandBus.dispatch({
        type,
        suggestionId: s.id,
      });
    } catch (_err) {
      clearSubscription();
      unlockActionButtons();
    }
  };

  if (acceptBtn) {
    acceptBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (acceptBtn.disabled) return;
      dispatchSuggestionAction('review:accept-suggestion', acceptBtn);
    };
  }

  if (rejectBtn) {
    rejectBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (rejectBtn.disabled) return;
      dispatchSuggestionAction('review:reject-suggestion', rejectBtn);
    };
  }

  return dom;
}

export const reviewTheme = EditorView.baseTheme({
  '.cm-track-change-insert': {
    backgroundColor: 'color-mix(in srgb, var(--success) 18%, transparent)',
    textDecoration: 'underline',
    textDecorationColor: 'var(--success)',
    textDecorationThickness: '2px',
    borderRadius: '2px',
    cursor: 'pointer',
  },
  '.cm-track-change-delete': {
    backgroundColor: 'color-mix(in srgb, var(--destructive) 18%, transparent)',
    textDecoration: 'line-through',
    textDecorationColor: 'var(--destructive)',
    textDecorationThickness: '2px',
    color: 'var(--destructive)',
    borderRadius: '2px',
    cursor: 'pointer',
  },
  '.cm-track-change-replace': {
    backgroundColor: 'color-mix(in srgb, var(--primary) 18%, transparent)',
    textDecoration: 'underline',
    textDecorationColor: 'var(--primary)',
    borderRadius: '2px',
    cursor: 'pointer',
  },
  '.cm-comment-highlight': {
    backgroundColor: 'color-mix(in srgb, var(--warning) 22%, transparent)',
    borderBottom: '1px solid color-mix(in srgb, var(--warning) 45%, transparent)',
    borderRadius: '2px',
    cursor: 'pointer',
  },
  '.cm-review-gutter': {
    width: 'auto',
    minWidth: '0',
    userSelect: 'none',
  },
  '.cm-review-gutter .cm-gutterElement': {
    padding: '0 2px 0 0',
  },
  '.cm-lineNumbers .cm-gutterElement.cm-track-gutter-insert': {
    boxShadow: 'inset -2px 0 0 var(--success)',
  },
  '.cm-lineNumbers .cm-gutterElement.cm-track-gutter-delete': {
    boxShadow: 'inset -2px 0 0 var(--destructive)',
  },
  '.cm-lineNumbers .cm-gutterElement.cm-track-gutter-modify': {
    boxShadow: 'inset -2px 0 0 var(--primary)',
  },
  '.cm-review-gutter-marker': {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    position: 'relative',
    width: '14px',
    height: '100%',
  },
  '.cm-review-gutter-count': {
    position: 'absolute',
    top: '-3px',
    right: '-3px',
    fontSize: '8px',
    fontWeight: '600',
    backgroundColor: 'var(--warning)',
    color: 'var(--warning-foreground, var(--canvas))',
    borderRadius: '999px',
    padding: '0 3px',
    lineHeight: '10px',
  },
  '.cm-track-tooltip': {
    backgroundColor: 'var(--popover)',
    color: 'var(--popover-foreground)',
    border: '1px solid var(--border)',
    borderRadius: '8px',
    padding: '10px 12px',
    boxShadow: 'var(--shadow-overlay)',
    fontSize: '11px',
    zIndex: 999,
    minWidth: '220px',
    maxWidth: '320px',
    fontFamily: 'var(--font-sans, system-ui, -apple-system, sans-serif)',
  },
  '.cm-track-header': {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '8px',
    marginBottom: '8px',
  },
  '.cm-track-author-info': {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    minWidth: '0',
  },
  '.cm-track-avatar': {
    width: '18px',
    height: '18px',
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '9px',
    fontWeight: '600',
    color: 'var(--canvas)',
    flexShrink: '0',
  },
  '.cm-track-author-details': {
    display: 'flex',
    flexDirection: 'column',
    minWidth: '0',
    lineHeight: '1.2',
  },
  '.cm-track-author-name': {
    fontWeight: '600',
    fontSize: '11px',
    color: 'var(--foreground)',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    maxWidth: '120px',
  },
  '.cm-track-time': {
    fontSize: '9px',
    color: 'var(--muted-foreground)',
  },
  '.cm-track-type-badge': {
    fontSize: '9px',
    fontWeight: '600',
    textTransform: 'uppercase',
    padding: '2px 5px',
    borderRadius: '3px',
    letterSpacing: '0.03em',
    flexShrink: '0',
  },
  '.cm-track-diff-preview': {
    fontFamily: 'var(--font-mono, monospace)',
    fontSize: '11px',
    backgroundColor: 'color-mix(in srgb, var(--muted) 50%, transparent)',
    borderRadius: '4px',
    padding: '6px 8px',
    marginBottom: '8px',
    maxHeight: '80px',
    overflowY: 'auto',
    wordBreak: 'break-word',
    lineHeight: '1.4',
  },
  '.cm-track-diff-del': {
    color: 'var(--destructive)',
    textDecoration: 'line-through',
  },
  '.cm-track-diff-ins': {
    color: 'var(--success)',
  },
  '.cm-track-desc': {
    fontStyle: 'italic',
    fontSize: '10px',
    color: 'var(--muted-foreground)',
    marginBottom: '8px',
    lineHeight: '1.3',
  },
  '.cm-track-actions': {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: '6px',
    paddingTop: '4px',
    borderTop: '1px solid var(--border)',
  },
  '.cm-track-btn': {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    padding: '3px 8px',
    borderRadius: '4px',
    fontSize: '11px',
    fontWeight: '500',
    cursor: 'pointer',
    border: 'none',
    transition: 'color 0.15s ease, background-color 0.15s ease, border-color 0.15s ease',
  },
  '.cm-track-btn-accept': {
    backgroundColor: 'var(--primary)',
    color: 'var(--primary-foreground)',
    '&:hover': {
      filter: 'brightness(1.1)',
    },
  },
  '.cm-track-btn-reject': {
    backgroundColor: 'transparent',
    color: 'var(--muted-foreground)',
    border: '1px solid var(--border)',
    '&:hover': {
      backgroundColor: 'color-mix(in srgb, var(--destructive) 15%, transparent)',
      color: 'var(--destructive)',
      borderColor: 'var(--destructive)',
    },
  },
});
