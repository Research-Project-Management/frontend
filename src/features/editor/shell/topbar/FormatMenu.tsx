'use client';

/**
 * FormatMenu.tsx
 *
 * Overleaf-parity Topbar Format Menu (Block 7: UI Shell Layer):
 * - Bold (Ctrl B)
 * - Italics (Ctrl I)
 * --- Separator ---
 * - Bullet list
 * - Numbered list
 * - Increase indentation
 * - Decrease indentation
 * --- Separator ---
 * - Paragraph styles (Header label)
 * - Normal
 * - Section
 * - Subsection
 * - Subsubsection
 * - Paragraph
 * - Subparagraph
 * Location: `features/editor/core/shell/topbar/FormatMenu.tsx`
 */

import React, { useMemo, useCallback } from 'react';
import {
  MenubarMenu,
  MenubarTrigger,
  MenubarContent,
  MenubarItem,
  MenubarLabel,
  MenubarSeparator,
  MenubarShortcut,
} from '@/shared/components/ui/menubar';
import { toast } from 'sonner';
import { useEditorInstance } from '@/features/editor/core/hooks/useEditorInstance';
import { useSettingsStore } from '@/features/editor/core/store/settings.store';
import { useEffectiveSessionMode, usePageStore } from '@/features/editor/core/store/editor.store';
import { isEffectiveSessionReadOnly } from '@/features/editor/domain/permissions/editing-capability.policy';
import { editorCommandBus } from '@/features/editor/core/bus/command-bus';
import { isMacPlatform } from '@/features/editor/domain/constants/editor.constants';
import { formatBibtexContent } from '@/features/editor/domain/latex/bib-parser';
import type { LatexFormatType } from '@/features/editor/domain/types/ports/editor-engine.port';

export function FormatMenu({ value = 'format' }: { value?: string } = {}) {
  const { engine } = useEditorInstance();
  const isLocked = isEffectiveSessionReadOnly(useEffectiveSessionMode());
  const editorMode = useSettingsStore((s) => s.editorMode);
  const activeFileTitle = usePageStore(
    (s) => s.activeFilePage?.title || s.currentPage?.title || '',
  );
  const isBibFile = activeFileTitle.toLowerCase().endsWith('.bib');

  // Platform-aware modifier label
  const isMac = useMemo(() => isMacPlatform(), []);
  const modLabel = isMac ? '⌘' : 'Ctrl ';

  const handleFormatBib = useCallback(() => {
    if (isLocked || !engine) return;
    const raw = engine.getContent();
    if (!raw.trim()) return;
    const formatted = formatBibtexContent(raw);
    if (formatted !== raw) {
      engine.setContent(formatted);
    } else {
      toast.info('Already formatted', { id: 'format-bib' });
    }
    engine.focus();
  }, [engine, isLocked]);

  const handleFormat = useCallback(
    (format: LatexFormatType) => {
      if (isLocked) return;
      if (editorMode === 'visual') {
        editorCommandBus.dispatch({ type: 'editor:visual-command', command: format });
      } else {
        editorCommandBus.dispatch({ type: 'editor:format', format });
      }
      engine?.focus();
    },
    [editorMode, engine, isLocked],
  );

  const handleList = useCallback(
    (env: 'itemize' | 'enumerate') => {
      if (isLocked) return;
      if (editorMode === 'visual') {
        editorCommandBus.dispatch({
          type: 'editor:visual-command',
          command: env === 'itemize' ? 'bulletList' : 'orderedList',
        });
      } else if (engine) {
        const selected = engine.getSelectedText();
        if (selected) {
          const lines = selected.split('\n');
          const indented = lines.map((l: string) => `  \\item ${l}`).join('\n');
          engine.insertText(`\\begin{${env}}\n${indented}\n\\end{${env}}\n`);
        } else {
          engine.insertText(`\\begin{${env}}\n  \\item \n\\end{${env}}\n`);
        }
      }
      engine?.focus();
    },
    [editorMode, engine, isLocked],
  );

  const handleIndent = useCallback(() => {
    if (isLocked) return;
    editorCommandBus.dispatch({ type: 'editor:indent' });
  }, [isLocked]);

  const handleOutdent = useCallback(() => {
    if (isLocked) return;
    editorCommandBus.dispatch({ type: 'editor:outdent' });
  }, [isLocked]);

  return (
    <MenubarMenu value={value}>
      <MenubarTrigger className="px-2.5 py-1 text-xs font-medium text-foreground hover:bg-sidebar-hover data-[state=open]:bg-sidebar-accent cursor-pointer rounded-md outline-none focus-visible:ring-1 focus-visible:ring-ring select-none transition-colors">
        Format
      </MenubarTrigger>

      <MenubarContent
        align="start"
        className="w-72 min-w-[280px] p-1 rounded-md border border-border bg-popover text-popover-foreground shadow-raised-200 text-xs select-none"
      >
        {/* 1. Basic Inline Formatting */}
        <MenubarItem
          disabled={isLocked}
          onClick={() => handleFormat('bold')}
          className="px-2.5 py-1.5 cursor-pointer text-xs rounded-sm hover:bg-accent hover:text-accent-foreground flex items-center justify-between"
        >
          <span className="whitespace-nowrap">Bold</span>
          <MenubarShortcut className="text-11 text-muted-foreground/80 font-mono tracking-tight ml-auto whitespace-nowrap shrink-0">
            {modLabel}B
          </MenubarShortcut>
        </MenubarItem>

        <MenubarItem
          disabled={isLocked}
          onClick={() => handleFormat('italic')}
          className="px-2.5 py-1.5 cursor-pointer text-xs rounded-sm hover:bg-accent hover:text-accent-foreground flex items-center justify-between"
        >
          <span className="whitespace-nowrap">Italics</span>
          <MenubarShortcut className="text-11 text-muted-foreground/80 font-mono tracking-tight ml-auto whitespace-nowrap shrink-0">
            {modLabel}I
          </MenubarShortcut>
        </MenubarItem>

        <MenubarItem
          disabled={isLocked}
          onClick={() => handleFormat('underline')}
          className="px-2.5 py-1.5 cursor-pointer text-xs rounded-sm hover:bg-accent hover:text-accent-foreground flex items-center justify-between"
        >
          <span className="whitespace-nowrap">Underline</span>
          <MenubarShortcut className="text-11 text-muted-foreground/80 font-mono tracking-tight ml-auto whitespace-nowrap shrink-0">
            {modLabel}U
          </MenubarShortcut>
        </MenubarItem>

        <MenubarSeparator />

        {/* 2. Lists & Indentation */}
        <MenubarItem
          disabled={isLocked}
          onClick={() => handleList('itemize')}
          className="px-2.5 py-1.5 cursor-pointer text-xs rounded-sm hover:bg-accent hover:text-accent-foreground"
        >
          <span className="whitespace-nowrap">Bullet list</span>
        </MenubarItem>

        <MenubarItem
          disabled={isLocked}
          onClick={() => handleList('enumerate')}
          className="px-2.5 py-1.5 cursor-pointer text-xs rounded-sm hover:bg-accent hover:text-accent-foreground"
        >
          <span className="whitespace-nowrap">Numbered list</span>
        </MenubarItem>

        <MenubarItem
          disabled={isLocked}
          onClick={handleIndent}
          className="px-2.5 py-1.5 cursor-pointer text-xs rounded-sm hover:bg-accent hover:text-accent-foreground"
        >
          <span className="whitespace-nowrap">Increase indentation</span>
        </MenubarItem>

        <MenubarItem
          disabled={isLocked}
          onClick={handleOutdent}
          className="px-2.5 py-1.5 cursor-pointer text-xs rounded-sm hover:bg-accent hover:text-accent-foreground"
        >
          <span className="whitespace-nowrap">Decrease indentation</span>
        </MenubarItem>

        <MenubarSeparator />

        {/* 3. Paragraph styles Section */}
        <MenubarLabel className="px-2.5 pt-1.5 pb-1 text-11 font-medium text-muted-foreground/80 select-none pointer-events-none tracking-tight whitespace-nowrap">
          Paragraph styles
        </MenubarLabel>

        <MenubarItem
          disabled={isLocked}
          onClick={() => handleFormat('normal')}
          className="px-2.5 py-1.5 cursor-pointer text-xs rounded-sm hover:bg-accent hover:text-accent-foreground"
        >
          <span className="whitespace-nowrap">Normal</span>
        </MenubarItem>

        <MenubarItem
          disabled={isLocked}
          onClick={() => handleFormat('section')}
          className="px-2.5 py-1.5 cursor-pointer text-xs rounded-sm hover:bg-accent hover:text-accent-foreground"
        >
          <span className="whitespace-nowrap">Section</span>
        </MenubarItem>

        <MenubarItem
          disabled={isLocked}
          onClick={() => handleFormat('subsection')}
          className="px-2.5 py-1.5 cursor-pointer text-xs rounded-sm hover:bg-accent hover:text-accent-foreground"
        >
          <span className="whitespace-nowrap">Subsection</span>
        </MenubarItem>

        <MenubarItem
          disabled={isLocked}
          onClick={() => handleFormat('subsubsection')}
          className="px-2.5 py-1.5 cursor-pointer text-xs rounded-sm hover:bg-accent hover:text-accent-foreground"
        >
          <span className="whitespace-nowrap">Subsubsection</span>
        </MenubarItem>

        <MenubarItem
          disabled={isLocked}
          onClick={() => handleFormat('paragraph')}
          className="px-2.5 py-1.5 cursor-pointer text-xs rounded-sm hover:bg-accent hover:text-accent-foreground"
        >
          <span className="whitespace-nowrap">Paragraph</span>
        </MenubarItem>

        <MenubarItem
          disabled={isLocked}
          onClick={() => handleFormat('subparagraph')}
          className="px-2.5 py-1.5 cursor-pointer text-xs rounded-sm hover:bg-accent hover:text-accent-foreground"
        >
          <span className="whitespace-nowrap">Subparagraph</span>
        </MenubarItem>

        {isBibFile && (
          <>
            <MenubarSeparator className="my-1 bg-border" />
            <MenubarItem
              disabled={isLocked}
              onClick={handleFormatBib}
              className="px-2.5 py-1.5 cursor-pointer text-xs rounded-sm hover:bg-accent hover:text-accent-foreground flex items-center justify-between"
            >
              <span className="whitespace-nowrap">Format BibTeX (.bib)</span>
            </MenubarItem>
          </>
        )}
      </MenubarContent>
    </MenubarMenu>
  );
}

export default FormatMenu;
