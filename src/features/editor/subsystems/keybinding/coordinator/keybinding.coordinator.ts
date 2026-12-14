/**
 * keybinding.coordinator.ts
 *
 * Centralized Keyboard Shortcut Router & Scope Manager.
 * Shortcut definitions live in `../model/default-shortcuts.ts`.
 */

import { isMacPlatform } from '@/features/editor/domain/constants/editor.constants';
import {
  createDefaultShortcuts,
  type KeybindingScope,
  type ShortcutDefinition,
} from '../model/default-shortcuts';

export type { KeybindingScope, ShortcutDefinition };

interface ParsedShortcut {
  readonly shortcut: ShortcutDefinition;
  readonly targetKey: string;
  readonly needsMod: boolean;
  readonly needsCtrl: boolean;
  readonly needsShift: boolean;
  readonly needsAlt: boolean;
}

function parseShortcut(shortcut: ShortcutDefinition): ParsedShortcut {
  const parts = shortcut.key.split('-');
  const targetKey = parts[parts.length - 1].toLowerCase();
  return {
    shortcut,
    targetKey,
    needsMod: parts.includes('Mod'),
    needsCtrl: parts.includes('Ctrl'),
    needsShift: parts.includes('Shift'),
    needsAlt: parts.includes('Alt'),
  };
}

export class KeybindingCoordinator {
  private shortcutsByKey = new Map<string, ParsedShortcut[]>();
  private initialized = false;

  constructor() {
    for (const shortcut of createDefaultShortcuts(() => this.isEditorFocused())) {
      this.indexShortcut(shortcut);
    }
  }

  private indexShortcut(shortcut: ShortcutDefinition): void {
    const parsed = parseShortcut(shortcut);
    const bucket = this.shortcutsByKey.get(parsed.targetKey);
    if (bucket) {
      bucket.push(parsed);
    } else {
      this.shortcutsByKey.set(parsed.targetKey, [parsed]);
    }
  }

  public init(): () => void {
    if (typeof window === 'undefined' || this.initialized) {
      return () => {};
    }
    this.initialized = true;

    const handleKeyDown = (e: KeyboardEvent) => {
      this.handleGlobalKeyDown(e);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      this.initialized = false;
    };
  }

  public register(shortcut: ShortcutDefinition): () => void {
    const parsed = parseShortcut(shortcut);
    const bucket = this.shortcutsByKey.get(parsed.targetKey);
    if (bucket) {
      bucket.push(parsed);
    } else {
      this.shortcutsByKey.set(parsed.targetKey, [parsed]);
    }
    return () => {
      const current = this.shortcutsByKey.get(parsed.targetKey);
      if (!current) return;
      const next = current.filter((item) => item.shortcut.id !== shortcut.id);
      if (next.length > 0) {
        this.shortcutsByKey.set(parsed.targetKey, next);
      } else {
        this.shortcutsByKey.delete(parsed.targetKey);
      }
    };
  }

  private isFormInputElement(el: Element | null): boolean {
    if (!el) return false;
    const tag = el.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (el instanceof HTMLElement && el.isContentEditable && !el.closest('.cm-editor')) {
      return true;
    }
    return false;
  }

  private handleGlobalKeyDown(e: KeyboardEvent): void {
    if (e.isComposing || e.keyCode === 229) return;
    const keyLower = e.key.toLowerCase();
    const candidates = this.shortcutsByKey.get(keyLower);
    if (!candidates || candidates.length === 0) return;

    const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
    const inFormInput = this.isFormInputElement(activeEl);
    const isMac = isMacPlatform();
    const ctrl = e.ctrlKey;
    const meta = e.metaKey;
    const shift = e.shiftKey;
    const alt = e.altKey;

    for (const parsed of candidates) {
      const { shortcut } = parsed;
      if (inFormInput && (!shortcut.scope || shortcut.scope === 'any') && keyLower !== 'escape') {
        continue;
      }
      if (this.matchesParsed(parsed, ctrl, meta, shift, alt, isMac)) {
        if (this.isScopeActive(shortcut.scope)) {
          shortcut.handler(e);
          return;
        }
      }
    }
  }

  private matchesParsed(
    parsed: ParsedShortcut,
    ctrl: boolean,
    meta: boolean,
    shift: boolean,
    alt: boolean,
    isMac: boolean,
  ): boolean {
    const wantMeta = isMac ? parsed.needsMod : false;
    const wantCtrl = isMac ? parsed.needsCtrl : parsed.needsMod || parsed.needsCtrl;
    return (
      ctrl === wantCtrl &&
      meta === wantMeta &&
      shift === parsed.needsShift &&
      alt === parsed.needsAlt
    );
  }

  private isScopeActive(scope?: KeybindingScope): boolean {
    if (!scope || scope === 'any') return true;
    if (typeof document === 'undefined') return false;

    const activeEl = document.activeElement;
    if (!activeEl) return false;

    switch (scope) {
      case 'editorTextFocus':
        return activeEl.classList.contains('cm-content') || Boolean(activeEl.closest('.cm-editor'));
      case 'viewerFocus':
        return Boolean(
          activeEl.closest('[role="toolbar"]') || activeEl.closest('.react-pdf__Document'),
        );
      default: {
        const exhaustiveCheck: never = scope;
        return exhaustiveCheck;
      }
    }
  }

  private isEditorFocused(): boolean {
    if (typeof document === 'undefined') return false;
    const activeEl = document.activeElement;
    if (!activeEl) return false;
    return (
      activeEl.classList.contains('cm-content') ||
      Boolean(activeEl.closest('.cm-editor')) ||
      Boolean(activeEl.closest('.ProseMirror'))
    );
  }
}

export const keybindingCoordinator = new KeybindingCoordinator();
