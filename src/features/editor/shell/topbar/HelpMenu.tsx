'use client';

/**
 * HelpMenu.tsx
 *
 * Topbar Help dropdown menu.
 */

import React from 'react';
import {
  MenubarMenu,
  MenubarTrigger,
  MenubarContent,
  MenubarItem,
} from '@/shared/components/ui/menubar';

function HelpMenu({ value = 'help' }: { value?: string } = {}) {
  return (
    <MenubarMenu value={value}>
      <MenubarTrigger className="px-2.5 py-1 text-xs font-medium text-foreground hover:bg-sidebar-hover data-[state=open]:bg-sidebar-accent cursor-pointer rounded-md outline-none focus-visible:ring-1 focus-visible:ring-ring select-none transition-colors">
        Help
      </MenubarTrigger>

      <MenubarContent className="min-w-36 text-xs select-none">
        <MenubarItem disabled className="cursor-default justify-center text-muted-foreground">
          Coming soon
        </MenubarItem>
      </MenubarContent>
    </MenubarMenu>
  );
}

export default HelpMenu;
