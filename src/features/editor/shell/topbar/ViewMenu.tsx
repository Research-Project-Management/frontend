'use client';

/**
 * ViewMenu.tsx
 *
 * Topbar View dropdown menu (Focus mode & editor visibility toggles).
 */

import React from 'react';
import { Check, Scan } from 'lucide-react';
import {
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarSeparator,
  MenubarTrigger,
} from '@/shared/components/ui/menubar';
import { useSettingsStore } from '@/features/editor/core/store/settings.store';
import { useWorkspaceStore } from '@/features/editor/core/store/workspace.store';
import { useShallow } from 'zustand/react/shallow';
import { toggleFocusMode } from './LayoutSwitcher';

function ViewMenu() {
  const {
    showEditorTabs,
    toggleShowEditorTabs,
    showEquationPreview,
    toggleShowEquationPreview,
  } = useSettingsStore(
    useShallow((s) => ({
      showEditorTabs: s.showEditorTabs,
      toggleShowEditorTabs: s.toggleShowEditorTabs,
      showEquationPreview: s.showEquationPreview,
      toggleShowEquationPreview: s.toggleShowEquationPreview,
    })),
  );

  const fileOutlineOpen = useWorkspaceStore((s) => s.fileOutlineOpen);

  return (
    <MenubarMenu>
      <MenubarTrigger className="px-2.5 py-1 text-xs font-medium text-foreground hover:bg-sidebar-hover data-[state=open]:bg-sidebar-accent cursor-pointer rounded-md outline-none focus-visible:ring-1 focus-visible:ring-ring select-none transition-colors">
        View
      </MenubarTrigger>

      <MenubarContent className="min-w-56 text-xs select-none">
        <MenubarItem
          onClick={toggleFocusMode}
          className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-sm text-foreground hover:bg-muted focus:bg-muted focus:text-foreground cursor-pointer transition-colors text-xs font-medium select-none"
        >
          <Scan className="size-3.5 text-foreground shrink-0" />
          <span className="flex-1 text-xs whitespace-nowrap">Focus mode</span>
          <kbd className="text-11 font-mono text-muted-foreground ml-auto whitespace-nowrap shrink-0">
            Ctrl Shift M
          </kbd>
        </MenubarItem>

        <MenubarSeparator />

        <MenubarItem
          onClick={toggleShowEditorTabs}
          className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-sm text-foreground hover:bg-muted focus:bg-muted focus:text-foreground cursor-pointer transition-colors text-xs font-medium select-none"
        >
          <div className="size-4 flex items-center justify-center shrink-0">
            {showEditorTabs && <Check className="size-3.5 text-foreground stroke-[2.5]" />}
          </div>
          <span className="flex-1 text-xs whitespace-nowrap">Show editor tabs</span>
        </MenubarItem>

        <MenubarItem
          onClick={toggleShowEquationPreview}
          className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-sm text-foreground hover:bg-muted focus:bg-muted focus:text-foreground cursor-pointer transition-colors text-xs font-medium select-none"
        >
          <div className="size-4 flex items-center justify-center shrink-0">
            {showEquationPreview && <Check className="size-3.5 text-foreground stroke-[2.5]" />}
          </div>
          <span className="flex-1 text-xs whitespace-nowrap">Show equation preview</span>
        </MenubarItem>

        <MenubarItem
          onClick={() => {
            useWorkspaceStore.getState().setSidebarLeftOpen(true);
            useWorkspaceStore.getState().setActiveSidebarTab('files');
            useWorkspaceStore.getState().toggleFileOutline();
          }}
          className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-sm text-foreground hover:bg-muted focus:bg-muted focus:text-foreground cursor-pointer transition-colors text-xs font-medium select-none"
        >
          <div className="size-4 flex items-center justify-center shrink-0">
            {fileOutlineOpen && <Check className="size-3.5 text-foreground stroke-[2.5]" />}
          </div>
          <span className="flex-1 text-xs whitespace-nowrap">Show file outline</span>
        </MenubarItem>
      </MenubarContent>
    </MenubarMenu>
  );
}

export default ViewMenu;
