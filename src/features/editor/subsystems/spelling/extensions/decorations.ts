/**
 * subsystems/spelling/extensions/decorations.ts
 *
 * Pure CodeMirror 6 spelling StateField (decorations + per-editor ignored words),
 * atomic StateEffects, range lookup, and underline theme.
 */

import {
  StateField,
  StateEffect,
  RangeSetBuilder,
  type Transaction,
} from '@codemirror/state';
import {
  EditorView,
  Decoration,
  type DecorationSet,
} from '@codemirror/view';
import { isRecord } from '@/features/editor/domain/utils/type-guards';

export interface SpellErrorRange {
  from: number;
  to: number;
  word: string;
  suggestions: string[];
}

interface SpellingFieldState {
  decorations: DecorationSet;
  ignoredWords: ReadonlySet<string>;
}

export interface SpliceWindowErrorsPayload {
  readonly windowFrom: number;
  readonly windowTo: number;
  readonly errors: readonly SpellErrorRange[];
}

export const setErrorsEffect = StateEffect.define<SpellErrorRange[]>();
export const spliceWindowErrorsEffect = StateEffect.define<SpliceWindowErrorsPayload>();
export const ignoreWordEffect = StateEffect.define<string>();
export const unignoreWordEffect = StateEffect.define<string>();
export const clearErrorsEffect = StateEffect.define<void>();

const createErrorMark = (word: string, suggestions: string[]) =>
  Decoration.mark({
    class: 'cm-spell-error',
    word,
    suggestions,
  });

export const spellingStateField = StateField.define<SpellingFieldState>({
  create() {
    return {
      decorations: Decoration.none,
      ignoredWords: new Set<string>(),
    };
  },
  update(state, tr: Transaction): SpellingFieldState {
    if (!tr.docChanged && tr.effects.length === 0) {
      return state;
    }

    let decorations = tr.docChanged
      ? tr.isUserEvent('input.complete.spelling')
        ? state.decorations
            .update({ filter: (from, to) => !tr.changes.touchesRange(from, to) })
            .map(tr.changes)
        : state.decorations.map(tr.changes)
      : state.decorations;
    let ignoredWords = state.ignoredWords;

    for (const effect of tr.effects) {
      if (effect.is(setErrorsEffect)) {
        const builder = new RangeSetBuilder<Decoration>();
        const items = effect.value;
        let isSorted = true;
        for (let i = 1; i < items.length; i++) {
          if (items[i].from < items[i - 1].from) {
            isSorted = false;
            break;
          }
        }
        const ordered = isSorted ? items : [...items].sort((a, b) => a.from - b.from);
        for (const item of ordered) {
          if (
            item.from < item.to &&
            item.to <= tr.newDoc.length &&
            !ignoredWords.has(item.word.toLowerCase())
          ) {
            builder.add(item.from, item.to, createErrorMark(item.word, item.suggestions));
          }
        }
        decorations = builder.finish();
      } else if (effect.is(spliceWindowErrorsEffect)) {
        const { windowFrom, windowTo, errors } = effect.value;
        const clampedFrom = Math.max(0, Math.min(windowFrom, tr.newDoc.length));
        const clampedTo = Math.max(clampedFrom, Math.min(windowTo, tr.newDoc.length));
        const toAdd = [];
        for (const item of errors) {
          if (
            item.from >= clampedFrom &&
            item.from < item.to &&
            item.to <= clampedTo &&
            !ignoredWords.has(item.word.toLowerCase())
          ) {
            toAdd.push(createErrorMark(item.word, item.suggestions).range(item.from, item.to));
          }
        }
        decorations = decorations.update({
          filterFrom: clampedFrom,
          filterTo: clampedTo,
          filter: (from, to) => to <= clampedFrom || from >= clampedTo,
          ...(toAdd.length > 0 ? { add: toAdd, sort: true } : {}),
        });
      } else if (effect.is(ignoreWordEffect)) {
        const target = effect.value.toLowerCase();
        const nextIgnored = new Set(ignoredWords);
        nextIgnored.add(target);
        ignoredWords = nextIgnored;

        const builder = new RangeSetBuilder<Decoration>();
        const iter = decorations.iter();
        while (iter.value !== null) {
          const rawSpec: unknown = iter.value.spec;
          const word =
            rawSpec && typeof rawSpec === 'object' && 'word' in rawSpec && typeof rawSpec.word === 'string'
              ? rawSpec.word
              : undefined;
          if (word && word.toLowerCase() !== target) {
            builder.add(iter.from, iter.to, iter.value);
          }
          iter.next();
        }
        decorations = builder.finish();
      } else if (effect.is(unignoreWordEffect)) {
        const target = effect.value.toLowerCase();
        if (ignoredWords.has(target)) {
          const nextIgnored = new Set(ignoredWords);
          nextIgnored.delete(target);
          ignoredWords = nextIgnored;
        }
      } else if (effect.is(clearErrorsEffect)) {
        decorations = Decoration.none;
      }
    }

    return { decorations, ignoredWords };
  },
  provide: (field) => EditorView.decorations.from(field, (s) => s.decorations),
});

export function findErrorAt(view: EditorView, pos: number): SpellErrorRange | null {
  const fieldState = view.state.field(spellingStateField, false);
  if (!fieldState) return null;

  let found: SpellErrorRange | null = null;
  fieldState.decorations.between(pos, pos, (from, to, value) => {
    const spec = isRecord(value.spec) ? value.spec : null;
    if (spec && typeof spec.word === 'string' && spec.word && pos >= from && pos <= to) {
      const suggestions = Array.isArray(spec.suggestions)
        ? spec.suggestions.filter((s): s is string => typeof s === 'string')
        : [];
      found = {
        from,
        to,
        word: spec.word,
        suggestions,
      };
      return false;
    }
    return undefined;
  });

  return found;
}

export const spellingTheme = EditorView.theme({
  '.cm-spell-error': {
    textDecorationLine: 'underline',
    textDecorationStyle: 'wavy',
    textDecorationColor: 'color-mix(in srgb, var(--destructive, #CF222E) 85%, transparent)',
    textDecorationThickness: '1.2px',
    textUnderlineOffset: '2px',
    cursor: 'text',
  },
  '.cm-spell-error::selection': {
    textDecorationColor: 'var(--destructive, #CF222E)',
  },
});
