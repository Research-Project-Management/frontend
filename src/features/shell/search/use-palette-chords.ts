'use client';

import { useEffect, useRef } from 'react';
import type { PaletteCommandItem } from './palette-commands';

const CHORD_TIMEOUT_MS = 1_000;
const CHORD_PREFIXES = new Set(['n', 'o', 'g']);

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  if (target.isContentEditable) return true;
  return Boolean(
    target.closest('[contenteditable="true"], [role="textbox"], .cm-editor'),
  );
}

export interface UsePaletteChordsOptions {
  readonly enabled: boolean;
  readonly commands: readonly PaletteCommandItem[];
}

/**
 * Listens for two-key chord shortcuts (`N -> I`, `O -> P`, `G -> H`, etc.)
 * outside text inputs, CodeMirror editors, and open dialogs.
 */
export function usePaletteChords({ enabled, commands }: UsePaletteChordsOptions): void {
  const pendingRef = useRef<{ prefix: string; timerId: number } | null>(null);

  const chordMap = useRef<Map<string, PaletteCommandItem>>(new Map());
  useEffect(() => {
    const next = new Map<string, PaletteCommandItem>();
    for (const cmd of commands) {
      if (cmd.shortcut) {
        next.set(
          `${cmd.shortcut[0].toLowerCase()}:${cmd.shortcut[1].toLowerCase()}`,
          cmd,
        );
      }
    }
    chordMap.current = next;
  }, [commands]);

  useEffect(() => {
    const clearPending = () => {
      if (pendingRef.current !== null) {
        window.clearTimeout(pendingRef.current.timerId);
        pendingRef.current = null;
      }
    };

    if (!enabled) {
      clearPending();
      return undefined;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      if (isEditableElement(e.target)) return;
      if (document.querySelector('[role="dialog"]')) return;

      const key = e.key.toLowerCase();
      if (key.length !== 1) return;

      const pending = pendingRef.current;
      if (pending) {
        clearPending();
        const matched = chordMap.current.get(`${pending.prefix}:${key}`);
        if (matched) {
          e.preventDefault();
          matched.perform();
          return;
        }
      }

      if (CHORD_PREFIXES.has(key)) {
        const timerId = window.setTimeout(() => {
          pendingRef.current = null;
        }, CHORD_TIMEOUT_MS);
        pendingRef.current = { prefix: key, timerId };
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      clearPending();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [enabled]);
}
