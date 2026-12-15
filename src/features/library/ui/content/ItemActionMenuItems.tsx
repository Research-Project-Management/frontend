'use client';

import React from 'react';
import {
  Award,
  BookOpen,
  Copy,
  ExternalLink,
  FolderMinus,
  FolderPlus,
  Quote,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Star,
  TextQuote,
  Trash2,
} from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import type { Collection, CslStyle } from '@/features/library/types/core.types';
import { ItemMenuCollectionSublist } from './ItemMenuCollectionSublist';

export interface MenuPrimitiveSet {
  Item: React.ComponentType<{
    children: React.ReactNode;
    onClick?: () => void;
    variant?: 'default' | 'destructive';
    className?: string;
    title?: string;
  }>;
  Separator: React.ComponentType<{ className?: string }>;
  Sub: React.ComponentType<{ children: React.ReactNode }>;
  SubTrigger: React.ComponentType<{
    children: React.ReactNode;
    className?: string;
  }>;
  SubContent: React.ComponentType<{
    children: React.ReactNode;
    sideOffset?: number;
    className?: string;
  }>;
}

interface ItemActionMenuItemsProps {
  menu: MenuPrimitiveSet;
  isTrash: boolean;
  canEdit: boolean;
  collections: Collection[];
  availableStyles: Array<{ id: string; label: string }>;
  isStarred: boolean;
  isUserScope: boolean;
  isMyPublication: boolean;
  isRetracted: boolean;
  onOpen: () => void;
  onOpenInNewTab: () => void;
  onToggleStar?: () => void;
  onCopyCitationKey: () => void;
  onCopyInTextCitation: (style?: CslStyle) => void;
  onCopyBibliography: (style?: CslStyle) => void;
  onSelectCollection: (col: Collection) => Promise<void> | void;
  onDetachFromCollection?: () => void;
  onRefreshMetadata: () => void;
  onToggleMyPublications: () => void;
  onToggleRetraction: () => void;
  onDelete?: () => void;
  onRestore?: () => void;
  onPurge?: () => void;
  onBeforeCallback?: () => void;
}

const ITEM_CLASS =
  'h-8 gap-2.5 px-2.5 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none transition-colors';
const DESTRUCTIVE_ITEM_CLASS =
  'h-8 gap-2.5 px-2.5 text-12 font-normal whitespace-nowrap cursor-pointer text-destructive focus:text-destructive hover:bg-destructive/10 focus:bg-destructive/10 rounded-md outline-none transition-colors';

export function ItemActionMenuItems({
  menu,
  isTrash,
  canEdit,
  collections,
  availableStyles,
  isStarred,
  isUserScope,
  isMyPublication,
  isRetracted,
  onOpen,
  onOpenInNewTab,
  onToggleStar,
  onCopyCitationKey,
  onCopyInTextCitation,
  onCopyBibliography,
  onSelectCollection,
  onDetachFromCollection,
  onRefreshMetadata,
  onToggleMyPublications,
  onToggleRetraction,
  onDelete,
  onRestore,
  onPurge,
  onBeforeCallback,
}: ItemActionMenuItemsProps) {
  const {
    Item: MenuItem,
    Separator: MenuSeparator,
    Sub: MenuSub,
    SubTrigger: MenuSubTrigger,
    SubContent: MenuSubContent,
  } = menu;

  if (isTrash) {
    return (
      <>
        {canEdit && onRestore && (
          <MenuItem
            onClick={() => {
              onBeforeCallback?.();
              onRestore();
            }}
            className={ITEM_CLASS}
          >
            <RotateCcw className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
            <span>Restore</span>
          </MenuItem>
        )}

        {canEdit && onRestore && onPurge && <MenuSeparator className="my-1" />}

        {canEdit && onPurge && (
          <MenuItem
            variant="destructive"
            onClick={() => {
              onBeforeCallback?.();
              onPurge();
            }}
            className={DESTRUCTIVE_ITEM_CLASS}
          >
            <Trash2 className="size-3.5 text-destructive shrink-0" strokeWidth={1.5} />
            <span>Delete permanently</span>
          </MenuItem>
        )}
      </>
    );
  }

  return (
    <>
      <MenuItem onClick={onOpen} className={ITEM_CLASS}>
        <BookOpen className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
        <span>Open in Reader</span>
      </MenuItem>

      <MenuItem onClick={onOpenInNewTab} className={ITEM_CLASS}>
        <ExternalLink className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
        <span>Open in New Tab</span>
      </MenuItem>

      {canEdit && onToggleStar && (
        <MenuItem
          onClick={() => {
            onBeforeCallback?.();
            onToggleStar();
          }}
          className={ITEM_CLASS}
        >
          <Star
            className={cn(
              'size-3.5 shrink-0',
              isStarred ? 'text-warning fill-warning' : 'text-foreground',
            )}
            strokeWidth={1.5}
          />
          <span>{isStarred ? 'Remove from Starred' : 'Add to Starred'}</span>
        </MenuItem>
      )}

      <MenuSeparator className="my-1" />

      <MenuItem onClick={onCopyCitationKey} className={ITEM_CLASS}>
        <Copy className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
        <span>Copy Citation Key</span>
      </MenuItem>

      <MenuSub>
        <MenuSubTrigger className={ITEM_CLASS}>
          <TextQuote className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
          <span>Copy In-Text Citation</span>
        </MenuSubTrigger>
        <MenuSubContent
          sideOffset={6}
          className="w-48 p-1 text-12 shadow-raised-200 select-none max-h-64 overflow-y-auto"
        >
          {availableStyles.map((style) => (
            <MenuItem
              key={style.id}
              onClick={() => onCopyInTextCitation(style.id)}
              className="cursor-pointer text-12 py-1.5 px-2 truncate"
            >
              {style.label}
            </MenuItem>
          ))}
        </MenuSubContent>
      </MenuSub>

      <MenuSub>
        <MenuSubTrigger className={ITEM_CLASS}>
          <Quote className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
          <span>Copy Citation</span>
        </MenuSubTrigger>
        <MenuSubContent
          sideOffset={6}
          className="w-48 p-1 text-12 shadow-raised-200 select-none max-h-64 overflow-y-auto"
        >
          {availableStyles.map((style) => (
            <MenuItem
              key={style.id}
              onClick={() => onCopyBibliography(style.id)}
              className="cursor-pointer text-12 py-1.5 px-2 truncate"
            >
              {style.label}
            </MenuItem>
          ))}
          <MenuSeparator className="my-1" />
          <MenuItem
            onClick={() => onCopyBibliography('bibtex')}
            className="cursor-pointer text-12 py-1.5 px-2 font-mono text-11"
          >
            BibTeX
          </MenuItem>
        </MenuSubContent>
      </MenuSub>

      {canEdit && (collections.length > 0 || onDetachFromCollection) && (
        <>
          <MenuSeparator className="my-1" />

          {collections.length > 0 && (
            <MenuSub>
              <MenuSubTrigger className={ITEM_CLASS}>
                <FolderPlus className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                <span>Add to Collection</span>
              </MenuSubTrigger>
              <MenuSubContent
                sideOffset={6}
                className="w-52 text-12 shadow-raised-200 max-h-60 overflow-y-auto p-1"
              >
                <ItemMenuCollectionSublist
                  collections={collections}
                  renderItem={(col, displayLabel) => (
                    <MenuItem
                      key={col.id}
                      title={displayLabel}
                      onClick={() => void onSelectCollection(col)}
                      className="cursor-pointer truncate text-12 py-1.5 px-2"
                    >
                      <span className="truncate">{displayLabel}</span>
                    </MenuItem>
                  )}
                />
              </MenuSubContent>
            </MenuSub>
          )}

          {onDetachFromCollection && (
            <MenuItem
              onClick={() => {
                onBeforeCallback?.();
                onDetachFromCollection();
              }}
              className={ITEM_CLASS}
            >
              <FolderMinus className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
              <span>Remove from Collection</span>
            </MenuItem>
          )}
        </>
      )}

      {canEdit && (
        <>
          <MenuSeparator className="my-1" />

          <MenuItem onClick={onRefreshMetadata} className={ITEM_CLASS}>
            <RefreshCw className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
            <span>Refresh Metadata</span>
          </MenuItem>

          {(isUserScope || isMyPublication) && (
            <MenuItem onClick={onToggleMyPublications} className={ITEM_CLASS}>
              <Award className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
              <span>
                {isMyPublication
                  ? 'Remove from My Publications'
                  : 'Add to My Publications...'}
              </span>
            </MenuItem>
          )}

          <MenuItem onClick={onToggleRetraction} className={ITEM_CLASS}>
            <ShieldAlert className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
            <span>
              {isRetracted ? 'Remove Retraction Flag' : 'Flag as Retracted'}
            </span>
          </MenuItem>
        </>
      )}

      {canEdit && onDelete && (
        <>
          <MenuSeparator className="my-1" />
          <MenuItem
            variant="destructive"
            onClick={() => {
              onBeforeCallback?.();
              onDelete();
            }}
            className={DESTRUCTIVE_ITEM_CLASS}
          >
            <Trash2 className="size-3.5 text-destructive shrink-0" strokeWidth={1.5} />
            <span>Move to Trash</span>
          </MenuItem>
        </>
      )}
    </>
  );
}
