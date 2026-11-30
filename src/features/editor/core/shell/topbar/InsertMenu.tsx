'use client';

/**
 * InsertMenu.tsx
 *
 * Topbar Insert Dropdown Menu (Block 7: UI Shell Layer).
 * Location: `features/editor/core/shell/topbar/InsertMenu.tsx`
 */

import React from 'react';
import { AlignLeft, Tag, Heading } from 'lucide-react';
import {
  MenubarMenu,
  MenubarTrigger,
  MenubarContent,
  MenubarItem,
  MenubarSub,
  MenubarSubTrigger,
  MenubarSubContent,
  MenubarSeparator,
} from '@/shared/components/ui/menubar';
import { useEditorInstance } from '@/features/editor/core/hooks/useEditorInstance';
import { editorCommandBus } from '@/features/editor/core/bus/command-bus';
import { useEffectiveSessionMode } from '@/features/editor/core/store/editor.store';
import { useWorkspaceStore } from '@/features/editor/core/store/workspace.store';
import { useSettingsStore } from '@/features/editor/core/store/settings.store';
import { isEffectiveSessionReadOnly } from '@/features/editor/domain/permissions/editing-capability.policy';
import { DEFAULT_BIB_FILE } from '@/features/editor/domain/constants/editor.constants';

function InsertMenu({ value = 'insert' }: { value?: string } = {}) {
  const { engine } = useEditorInstance();
  const isLocked = isEffectiveSessionReadOnly(useEffectiveSessionMode());
  const rawMainBibFile = useSettingsStore((s) => s.mainBibFile);
  const aiAssistEnabled = useSettingsStore((s) => s.aiAssistEnabled);
  const resolvedBibFile =
    !rawMainBibFile || rawMainBibFile.trim() === '' || rawMainBibFile.trim().toLowerCase() === 'auto'
      ? DEFAULT_BIB_FILE
      : rawMainBibFile.trim();
  const rawStem = resolvedBibFile.replace(/\.bib$/i, '').trim();
  const bibStem = !rawStem || rawStem.toLowerCase() === 'auto' ? 'references' : rawStem;

  const insertSnippet = (snippet: string) => {
    if (isLocked) return;
    engine?.insertText(snippet);
    engine?.focus();
  };

  const handleComment = () => {
    editorCommandBus.dispatch({ type: 'review:create-comment' });
  };

  return (
    <MenubarMenu value={value}>
      <MenubarTrigger className="px-2.5 py-1 text-xs font-medium text-foreground hover:bg-sidebar-hover data-[state=open]:bg-sidebar-accent cursor-pointer rounded-md outline-none focus-visible:ring-1 focus-visible:ring-ring select-none transition-colors">
        Insert
      </MenubarTrigger>

      <MenubarContent className="min-w-56 text-xs select-none">
        {/* 1. Math > */}
        <MenubarSub>
          <MenubarSubTrigger disabled={isLocked} className="cursor-pointer">
            <span className="whitespace-nowrap">Math</span>
          </MenubarSubTrigger>
          <MenubarSubContent className="min-w-44 text-xs select-none">
            <MenubarItem
              disabled={isLocked}
              onClick={() => {
                if (isLocked) return;
                editorCommandBus.dispatch({ type: 'editor:format', format: 'inlineMath' });
                engine?.focus();
              }}
              className="cursor-pointer"
            >
              <span className="whitespace-nowrap">Inline math</span>
            </MenubarItem>
            <MenubarItem
              disabled={isLocked}
              onClick={() => insertSnippet('\\[\n  \n\\]\n')}
              className="cursor-pointer"
            >
              <span className="whitespace-nowrap">Display math</span>
            </MenubarItem>
            <MenubarItem
              disabled={isLocked}
              onClick={() => {
                if (isLocked) return;
                editorCommandBus.dispatch({ type: 'editor:format', format: 'equation' });
                engine?.focus();
              }}
              className="cursor-pointer"
            >
              <span className="whitespace-nowrap">Equation</span>
            </MenubarItem>
            {aiAssistEnabled && (
              <MenubarItem
                disabled={isLocked}
                onClick={() => {
                  if (isLocked) return;
                  editorCommandBus.dispatch({ type: 'dialog:open', dialog: 'equation-generator' });
                }}
                className="cursor-pointer"
              >
                <span className="whitespace-nowrap">Create with AI</span>
              </MenubarItem>
            )}
          </MenubarSubContent>
        </MenubarSub>

        {/* 2. Symbol */}
        <MenubarItem
          disabled={isLocked}
          onClick={() => {
            if (isLocked) return;
            editorCommandBus.dispatch({ type: 'dialog:open', dialog: 'symbol-palette' });
          }}
          className="cursor-pointer"
        >
          <span className="whitespace-nowrap">Symbol</span>
        </MenubarItem>

        {/* 3. Figure > */}
        <MenubarSub>
          <MenubarSubTrigger disabled={isLocked} className="cursor-pointer">
            <span className="whitespace-nowrap">Figure</span>
          </MenubarSubTrigger>
          <MenubarSubContent className="min-w-52 text-xs select-none">
            <MenubarItem
              disabled={isLocked}
              onClick={() => {
                if (isLocked) return;
                useWorkspaceStore.getState().setActiveSidebarTab('files');
                useWorkspaceStore.getState().setSidebarLeftOpen(true);
                editorCommandBus.dispatch({ type: 'dialog:open', dialog: 'add-files', payload: { initialTab: 'upload' } });
              }}
              className="cursor-pointer"
            >
              <span className="whitespace-nowrap">Upload from computer</span>
            </MenubarItem>
            <MenubarItem
              disabled={isLocked}
              onClick={() => {
                if (isLocked) return;
                editorCommandBus.dispatch({ type: 'dialog:open', dialog: 'figure-wizard' });
              }}
              className="cursor-pointer"
            >
              <span className="whitespace-nowrap">From project files</span>
            </MenubarItem>
          </MenubarSubContent>
        </MenubarSub>


        {/* 5. Table */}
        <MenubarItem
          disabled={isLocked}
          onClick={() => {
            if (isLocked) return;
            editorCommandBus.dispatch({ type: 'dialog:open', dialog: 'table-wizard' });
          }}
          className="cursor-pointer"
        >
          <span className="whitespace-nowrap">Table (Tabular)</span>
        </MenubarItem>

        {/* 6. Citation */}
        <MenubarItem
          disabled={isLocked}
          onClick={() => {
            if (isLocked) return;
            editorCommandBus.dispatch({ type: 'dialog:open', dialog: 'citation-picker' });
          }}
          className="cursor-pointer"
        >
          <span className="whitespace-nowrap">Citation</span>
        </MenubarItem>

        {/* 7. Link */}
        <MenubarItem
          disabled={isLocked}
          onClick={() => {
            if (isLocked) return;
            editorCommandBus.dispatch({ type: 'editor:format', format: 'link' });
            engine?.focus();
          }}
          className="cursor-pointer"
        >
          <span className="whitespace-nowrap">Link</span>
        </MenubarItem>

        {/* 8. Cross reference */}
        <MenubarItem
          disabled={isLocked}
          onClick={() => {
            if (isLocked) return;
            editorCommandBus.dispatch({ type: 'editor:format', format: 'ref' });
            engine?.focus();
          }}
          className="cursor-pointer"
        >
          <span className="whitespace-nowrap">Cross-reference</span>
        </MenubarItem>

        {/* Divider */}
        <MenubarSeparator />

        {/* 9. Comment */}
        <MenubarItem
          onClick={handleComment}
          className="cursor-pointer"
        >
          <span className="whitespace-nowrap">Comment</span>
        </MenubarItem>

        {/* Divider */}
        <MenubarSeparator />

        {/* 10. Bibliography > */}
        <MenubarSub>
          <MenubarSubTrigger disabled={isLocked} className="cursor-pointer">
            <span className="whitespace-nowrap">Bibliography</span>
          </MenubarSubTrigger>
          <MenubarSubContent className="min-w-48 text-xs select-none">
            <MenubarItem
              disabled={isLocked}
              onClick={() => insertSnippet('\\printbibliography\n')}
              className="cursor-pointer"
            >
              <span className="whitespace-nowrap">{'\\printbibliography (biblatex)'}</span>
            </MenubarItem>
            <MenubarItem
              disabled={isLocked}
              onClick={() => insertSnippet(`\\bibliography{${bibStem}}\n`)}
              className="cursor-pointer"
            >
              <span className="whitespace-nowrap">\bibliography&#123;{bibStem}&#125; (BibTeX)</span>
            </MenubarItem>
            <MenubarSub>
              <MenubarSubTrigger disabled={isLocked} className="cursor-pointer">
                <span className="whitespace-nowrap">{'\\bibliographystyle'}</span>
              </MenubarSubTrigger>
              <MenubarSubContent className="min-w-36 text-xs select-none">
                {['plain', 'ieeetr', 'alpha', 'abbrv', 'acm', 'unsrt', 'apalike'].map((style) => (
                  <MenubarItem
                    key={style}
                    disabled={isLocked}
                    onClick={() => insertSnippet(`\\bibliographystyle{${style}}\n`)}
                    className="cursor-pointer"
                  >
                    <span className="whitespace-nowrap">{style}</span>
                  </MenubarItem>
                ))}
              </MenubarSubContent>
            </MenubarSub>
          </MenubarSubContent>
        </MenubarSub>

        {/* Divider */}
        <MenubarSeparator />

        {/* 11. Abstract */}
        <MenubarItem
          disabled={isLocked}
          onClick={() => insertSnippet('\\begin{abstract}\n  \n\\end{abstract}\n')}
          className="flex items-center gap-2 cursor-pointer"
        >
          <AlignLeft className="size-3.5 text-foreground shrink-0" />
          <span className="whitespace-nowrap">Abstract</span>
        </MenubarItem>

        {/* 12. Keywords */}
        <MenubarItem
          disabled={isLocked}
          onClick={() => {
            if (isLocked) return;
            const docText = engine?.getContent?.() || '';
            const isIeeeTran = /\\documentclass(?:\[[^\]]*\])?\{IEEEtran\}/.test(docText);
            insertSnippet(
              isIeeeTran
                ? '\\begin{IEEEkeywords}\n  keyword1, keyword2\n\\end{IEEEkeywords}\n'
                : '\\noindent\\textbf{Keywords:} keyword1, keyword2\n',
            );
          }}
          className="flex items-center gap-2 cursor-pointer"
        >
          <Tag className="size-3.5 text-foreground shrink-0" />
          <span className="whitespace-nowrap">Keywords</span>
        </MenubarItem>

        {/* 13. Title */}
        <MenubarItem
          disabled={isLocked}
          onClick={() => insertSnippet('\\title{}\n')}
          className="flex items-center gap-2 cursor-pointer"
        >
          <Heading className="size-3.5 text-foreground shrink-0" />
          <span className="whitespace-nowrap">Title</span>
        </MenubarItem>
      </MenubarContent>
    </MenubarMenu>
  );
}

export default InsertMenu;
