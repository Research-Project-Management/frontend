'use client';

/**
 * EditMenu.tsx
 *
 * Topbar Edit Dropdown Menu (Block 7: UI Shell Layer).
 * Location: `features/editor/core/shell/topbar/EditMenu.tsx`
 */

import React from 'react';
import { MenubarMenu, MenubarTrigger, MenubarContent, MenubarItem, MenubarSeparator, MenubarShortcut } from '@/shared/components/ui/menubar';
import { editorCommandBus } from '@/features/editor/core/bus/command-bus';
import { ShieldCheck } from 'lucide-react';
import { useSearchStore } from '@/features/editor/core/store/search.store';
import { useEffectiveSessionMode } from '@/features/editor/core/store/editor.store';
import { isEffectiveSessionReadOnly } from '@/features/editor/domain/permissions/editing-capability.policy';

export function EditMenu({ value = 'edit' }: { value?: string } = {}) {
  const isLocked = isEffectiveSessionReadOnly(useEffectiveSessionMode());
  const handleUndo = () => {
    if (isLocked) return;
    editorCommandBus.dispatch({ type: 'editor:undo' });
  };
  const handleRedo = () => {
    if (isLocked) return;
    editorCommandBus.dispatch({ type: 'editor:redo' });
  };
  const handleSelectAll = () => editorCommandBus.dispatch({ type: 'editor:select-all' });
  const handleFind = () => {
    editorCommandBus.dispatch({ type: 'editor:find', open: true });
    editorCommandBus.dispatch({ type: 'editor:focus' });
  };
  const handleFindInProject = () => {
    useSearchStore.getState().setShowReplace(false);
    editorCommandBus.dispatch({ type: 'sidebar:open-panel', panel: 'Search' });
  };
  const handleReplaceInProject = () => {
    if (isLocked) return;
    useSearchStore.getState().setShowReplace(true);
    editorCommandBus.dispatch({ type: 'sidebar:open-panel', panel: 'Search', showReplace: true });
  };
  const handleLintPage = () => editorCommandBus.dispatch({ type: 'editor:lint-project' });

  return (
    <MenubarMenu value={value}>
      <MenubarTrigger className="px-2.5 py-1 text-xs font-medium text-foreground hover:bg-sidebar-hover data-[state=open]:bg-sidebar-accent cursor-pointer rounded-md outline-none focus-visible:ring-1 focus-visible:ring-ring select-none transition-colors">
        Edit
      </MenubarTrigger>
      <MenubarContent className="min-w-64 text-xs select-none">
        <MenubarItem disabled={isLocked} onClick={handleUndo} className="cursor-pointer">
          <span className="whitespace-nowrap">Undo</span>
          <MenubarShortcut>Ctrl Z</MenubarShortcut>
        </MenubarItem>
        <MenubarItem disabled={isLocked} onClick={handleRedo} className="cursor-pointer">
          <span className="whitespace-nowrap">Redo</span>
          <MenubarShortcut>Ctrl Y</MenubarShortcut>
        </MenubarItem>
        <MenubarSeparator />
        <MenubarItem onClick={handleFind} className="cursor-pointer">
          <span className="whitespace-nowrap">Find</span>
          <MenubarShortcut>Ctrl F</MenubarShortcut>
        </MenubarItem>
        <MenubarItem onClick={handleFindInProject} className="cursor-pointer">
          <span className="whitespace-nowrap">Find in files</span>
          <MenubarShortcut>Ctrl Shift F</MenubarShortcut>
        </MenubarItem>
        <MenubarItem disabled={isLocked} onClick={handleReplaceInProject} className="cursor-pointer">
          <span className="whitespace-nowrap">Replace in files</span>
          <MenubarShortcut>Ctrl Shift H</MenubarShortcut>
        </MenubarItem>
        <MenubarItem onClick={handleSelectAll} className="cursor-pointer">
          <span className="whitespace-nowrap">Select all</span>
          <MenubarShortcut>Ctrl A</MenubarShortcut>
        </MenubarItem>
        <MenubarSeparator />
        <MenubarItem onClick={handleLintPage} className="cursor-pointer">
          <ShieldCheck className="size-3.5 mr-2 text-foreground shrink-0" />
          <span className="whitespace-nowrap">Check syntax</span>
        </MenubarItem>
      </MenubarContent>
    </MenubarMenu>
  );
}

export default EditMenu;
