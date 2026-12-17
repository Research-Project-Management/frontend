'use client';

import React, { useState, useCallback } from 'react';
import { MoreVertical } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@/shared/components/ui/dropdown-menu';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
} from '@/shared/components/ui/context-menu';
import { useItemActionHandlers } from '@/features/library/core/coordinator/item-action.coordinator';
import type { Item, Collection } from '@/features/library/types/core.types';
import {
  ItemActionMenuItems,
  type MenuPrimitiveSet,
} from './ItemActionMenuItems';
import { Button } from '@/shared/components/ui/button';

const DROPDOWN_PRIMITIVES: MenuPrimitiveSet = {
  Item: DropdownMenuItem,
  Separator: DropdownMenuSeparator,
  Sub: DropdownMenuSub,
  SubTrigger: DropdownMenuSubTrigger,
  SubContent: DropdownMenuSubContent,
};

const CONTEXT_MENU_PRIMITIVES: MenuPrimitiveSet = {
  Item: ContextMenuItem,
  Separator: ContextMenuSeparator,
  Sub: ContextMenuSub,
  SubTrigger: ContextMenuSubTrigger,
  SubContent: ContextMenuSubContent,
};

interface ItemRowActionsProps {
  item: Item;
  spaceId?: string;
  isTrash?: boolean;
  collections?: Collection[];
  canEdit?: boolean;
  onToggleStar?: () => void;
  onDelete?: () => void;
  onRestore?: () => void;
  onPurge?: () => void;
  onAddToCollection?: (collectionId: string) => void;
  onMoveToCollection?: (collectionId: string) => void;
  onDetachFromCollection?: () => void;
  onOpenItem?: (id: string) => void;
  onOpenInNewTab?: (id: string) => void;
}

export const ItemRowActions = React.memo(function ItemRowActions({
  item,
  spaceId,
  isTrash = false,
  collections = [],
  canEdit = true,
  onToggleStar,
  onDelete,
  onRestore,
  onPurge,
  onAddToCollection,
  onMoveToCollection,
  onDetachFromCollection,
  onOpenItem,
  onOpenInNewTab,
}: ItemRowActionsProps) {
  const [isOpen, setIsOpen] = useState(false);
  const closeMenu = useCallback(() => setIsOpen(false), []);

  const {
    availableStyles,
    isStarred,
    isUserScope,
    isMyPublication,
    isRetracted,
    handleOpen,
    handleOpenInNewTab,
    handleCopyBibliography,
    handleCopyInTextCitation,
    handleCopyCitationKey,
    handleRefreshMetadata,
    handleToggleMyPublications,
    handleToggleRetraction,
    handleSelectCollection,
  } = useItemActionHandlers(item, {
    spaceId,
    isMenuOpen: isOpen,
    onOpenItem,
    onOpenInNewTab,
    onAddToCollection,
    onMoveToCollection,
    onAfterAction: closeMenu,
  });

  if (isTrash && !canEdit) {
    return null;
  }

  return (
    <div
      className={cn(
        'flex items-center justify-end transition-opacity duration-150',
        isOpen
          ? 'opacity-100'
          : 'opacity-0 [@media(hover:none)]:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 data-[state=open]:opacity-100',
      )}
    >
      <DropdownMenu open={isOpen} onOpenChange={setIsOpen} modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost"
            type="button"
            aria-label="More actions"
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            className={cn(
              'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-background', 'size-6 rounded-md flex items-center justify-center transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
              isOpen
                ? 'bg-background text-foreground border border-border'
                : 'text-muted-foreground hover:text-foreground hover:bg-background border border-transparent hover:border-border',
            )}
          >
            <MoreVertical className="size-3.5 shrink-0" strokeWidth={1.5} />
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          side="bottom"
          align="end"
          sideOffset={4}
          collisionPadding={12}
          onCloseAutoFocus={(e) => e.preventDefault()}
          className="min-w-[14.5rem] w-max max-w-xs p-1.5 rounded-md border border-border bg-popover text-popover-foreground z-50 shadow-raised-200 space-y-0.5 select-none"
          onClick={(e) => e.stopPropagation()}
        >
          <ItemActionMenuItems
            menu={DROPDOWN_PRIMITIVES}
            isTrash={isTrash}
            canEdit={canEdit}
            collections={collections}
            availableStyles={availableStyles}
            isStarred={isStarred}
            isUserScope={isUserScope}
            isMyPublication={isMyPublication}
            isRetracted={isRetracted}
            onOpen={handleOpen}
            onOpenInNewTab={handleOpenInNewTab}
            onToggleStar={onToggleStar}
            onCopyCitationKey={() => handleCopyCitationKey()}
            onCopyInTextCitation={handleCopyInTextCitation}
            onCopyBibliography={handleCopyBibliography}
            onSelectCollection={handleSelectCollection}
            onDetachFromCollection={onDetachFromCollection}
            onRefreshMetadata={handleRefreshMetadata}
            onToggleMyPublications={handleToggleMyPublications}
            onToggleRetraction={handleToggleRetraction}
            onDelete={onDelete}
            onRestore={onRestore}
            onPurge={onPurge}
            onBeforeCallback={closeMenu}
          />
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
});

export default ItemRowActions;

interface ItemContextMenuProps {
  children: React.ReactNode;
  item: Item;
  isTrash?: boolean;
  collections?: Collection[];
  canEdit?: boolean;
  onToggleStar?: () => void;
  onDelete?: () => void;
  onRestore?: () => void;
  onPurge?: () => void;
  onAddToCollection?: (collectionId: string) => void;
  onMoveToCollection?: (collectionId: string) => void;
  onDetachFromCollection?: () => void;
  onOpenItem?: (id: string) => void;
  onOpenInNewTab?: (id: string) => void;
  /** spaceId needed to call setMyPublication (project id or 'user') */
  spaceId?: string;
}

export function ItemContextMenu({
  children,
  item,
  isTrash = false,
  collections = [],
  canEdit = true,
  onToggleStar,
  onDelete,
  onRestore,
  onPurge,
  onAddToCollection,
  onMoveToCollection,
  onDetachFromCollection,
  onOpenItem,
  onOpenInNewTab,
  spaceId,
}: ItemContextMenuProps) {
  const [isOpen, setIsOpen] = useState(false);

  const {
    availableStyles,
    isStarred,
    isUserScope,
    isMyPublication,
    isRetracted,
    handleOpen,
    handleOpenInNewTab,
    handleCopyBibliography,
    handleCopyInTextCitation,
    handleCopyCitationKey,
    handleRefreshMetadata,
    handleToggleMyPublications,
    handleToggleRetraction,
    handleSelectCollection,
  } = useItemActionHandlers(item, {
    spaceId,
    isMenuOpen: isOpen,
    onOpenItem,
    onOpenInNewTab,
    onAddToCollection,
    onMoveToCollection,
  });

  if (isTrash && !canEdit) {
    return <>{children}</>;
  }

  return (
    <ContextMenu onOpenChange={setIsOpen}>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>

      <ContextMenuContent
        onClick={(e) => e.stopPropagation()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        className="min-w-[14.5rem] w-max max-w-xs text-12 shadow-raised-200 select-none p-1 rounded-md"
      >
        <ItemActionMenuItems
          menu={CONTEXT_MENU_PRIMITIVES}
          isTrash={isTrash}
          canEdit={canEdit}
          collections={collections}
          availableStyles={availableStyles}
          isStarred={isStarred}
          isUserScope={isUserScope}
          isMyPublication={isMyPublication}
          isRetracted={isRetracted}
          onOpen={handleOpen}
          onOpenInNewTab={handleOpenInNewTab}
          onToggleStar={onToggleStar}
          onCopyCitationKey={() => handleCopyCitationKey()}
          onCopyInTextCitation={handleCopyInTextCitation}
          onCopyBibliography={handleCopyBibliography}
          onSelectCollection={handleSelectCollection}
          onDetachFromCollection={onDetachFromCollection}
          onRefreshMetadata={handleRefreshMetadata}
          onToggleMyPublications={handleToggleMyPublications}
          onToggleRetraction={handleToggleRetraction}
          onDelete={onDelete}
          onRestore={onRestore}
          onPurge={onPurge}
        />
      </ContextMenuContent>
    </ContextMenu>
  );
}
