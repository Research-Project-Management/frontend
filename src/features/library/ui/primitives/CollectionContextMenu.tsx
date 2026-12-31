'use client';

import React, { useState, useMemo } from 'react';
import {
  Folder,
  FolderPlus,
  FolderOutput,
  FolderMinus,
  MoreVertical,
  Pencil,
  Trash2,
  Library,
  Copy,
  Download,
  Search,
  X,
} from 'lucide-react';
import { useActiveLibrarySpace } from '@/features/library/core/coordinator/navigation.coordinator';
import { getCanonicalSpaceId } from '@/shared/lib/space-scope';
import {
  type TreeNode,
  getCollectionAncestorPath,
  getValidMoveTargets,
  getValidReparentTargets,
} from '@/features/library/core/view-models/library.view-model';
import type { Collection } from '@/features/library/types/core.types';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
} from '@/shared/components/ui/dropdown-menu';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
  ContextMenuSub,
  ContextMenuSubTrigger,
  ContextMenuSubContent,
} from '@/shared/components/ui/context-menu';
import { executeExportCollectionFormat } from '@/features/library/core/coordinator/citation.coordinator';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';

export interface CollectionContextMenuProps {
  node: TreeNode;
  allCollections?: Collection[];
  validMoveTargets?: Collection[];
  canManageCollections?: boolean;
  onCreateSub: (parentId: string, parentName: string) => void;
  onStartRename: (id: string, name: string) => void;
  onMove: (collectionId: string, newParentId: string | null) => void;
  onCopy: (collectionId: string, targetParentId: string | null) => void;
  onExportBibtex?: (id: string, name: string) => void;
  onExportBundle?: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onDeleteWithItems: (id: string) => void;
}

interface CollectionMenuPrimitives {
  Item: React.ComponentType<{
    children: React.ReactNode;
    onClick?: () => void;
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
    className?: string;
  }>;
}

const DROPDOWN_MENU_PRIMITIVES: CollectionMenuPrimitives = {
  Item: DropdownMenuItem,
  Separator: DropdownMenuSeparator,
  Sub: DropdownMenuSub,
  SubTrigger: DropdownMenuSubTrigger,
  SubContent: DropdownMenuSubContent,
};

const CONTEXT_MENU_PRIMITIVES: CollectionMenuPrimitives = {
  Item: ContextMenuItem,
  Separator: ContextMenuSeparator,
  Sub: ContextMenuSub,
  SubTrigger: ContextMenuSubTrigger,
  SubContent: ContextMenuSubContent,
};

function CollectionTargetSublist({
  targets,
  allCollections,
  MenuItem,
  onSelect,
  emptyMessage,
}: {
  targets: Collection[];
  allCollections: Collection[];
  MenuItem: CollectionMenuPrimitives['Item'];
  onSelect: (targetId: string) => void;
  emptyMessage: string;
}) {
  const [query, setQuery] = useState('');

  const labeledTargets = useMemo(() => {
    const source = allCollections.length > 0 ? allCollections : targets;
    const byId = new Map<string, Collection>();
    for (const c of source) {
      if (c.id) byId.set(c.id, c);
    }
    const memo = new Map<string, string>();
    return targets.map((target) => {
      const ancestor = getCollectionAncestorPath(target.id, byId, memo);
      const label = ancestor ? `${ancestor} / ${target.name}` : target.name;
      return { target, label };
    });
  }, [allCollections, targets]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return labeledTargets;
    return labeledTargets.filter(
      ({ target, label }) =>
        target.name.toLowerCase().includes(q) || label.toLowerCase().includes(q),
    );
  }, [labeledTargets, query]);

  return (
    <>
      {targets.length > 5 && (
        <div
          className="flex items-center gap-1.5 px-2 h-7 mb-1 border-b border-border/60"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key !== 'Escape' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') {
              e.stopPropagation();
            }
          }}
        >
          <Search className="size-3 text-muted-foreground shrink-0" strokeWidth={1.5} />
          <Input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter collections..."
            aria-label="Filter collections"
            className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] flex-1 min-w-0 bg-transparent text-11 text-foreground placeholder:text-muted-foreground outline-none border-none"
          />
          {query && (
            <Button variant="ghost"
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear collection filter"
              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent size-4 flex items-center justify-center rounded text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="size-3" strokeWidth={1.5} />
            </Button>
          )}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="px-2 py-2 text-center text-11 text-muted-foreground">
          {query.trim() ? 'No matching collections' : emptyMessage}
        </div>
      ) : (
        filtered.map(({ target, label }) => (
          <MenuItem
            key={target.id}
            title={label}
            onClick={() => onSelect(target.id)}
            className="h-8 gap-2 px-2 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none transition-colors"
          >
            <Folder className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
            <span className="truncate">{label}</span>
          </MenuItem>
        ))
      )}
    </>
  );
}

const MENU_ITEM_CLS =
  'h-8 gap-2 px-2 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none transition-colors';
const SUB_CONTENT_CLS =
  'w-56 p-1 rounded-md border border-border bg-popover text-popover-foreground text-12 shadow-overlay space-y-0.5 select-none max-h-60 overflow-y-auto';

function CollectionMenuBody({
  menu,
  node,
  allCollections,
  validMoveTargets,
  validReparentTargets,
  canManageCollections,
  isNodeProjectScope,
  nodeSpaceId,
  rootLibraryName,
  onCreateSub,
  onStartRename,
  onMove,
  onCopy,
  onExportBibtex,
  onExportBundle,
  onDelete,
  onDeleteWithItems,
}: {
  menu: CollectionMenuPrimitives;
  node: TreeNode;
  allCollections: Collection[];
  validMoveTargets: Collection[];
  validReparentTargets: Collection[];
  canManageCollections: boolean;
  isNodeProjectScope: boolean;
  nodeSpaceId: string;
  rootLibraryName: string;
  onCreateSub: (parentId: string, parentName: string) => void;
  onStartRename: (id: string, name: string) => void;
  onMove: (collectionId: string, newParentId: string | null) => void;
  onCopy: (collectionId: string, targetParentId: string | null) => void;
  onExportBibtex?: (id: string, name: string) => void;
  onExportBundle?: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onDeleteWithItems: (id: string) => void;
}) {
  const {
    Item: MenuItem,
    Separator: MenuSeparator,
    Sub: MenuSub,
    SubTrigger: MenuSubTrigger,
    SubContent: MenuSubContent,
  } = menu;

  return (
    <>
      {canManageCollections && (
        <>
          <MenuItem onClick={() => onCreateSub(node.id, node.name)} className={MENU_ITEM_CLS}>
            <FolderPlus className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
            <span>New subcollection</span>
          </MenuItem>

          <MenuItem onClick={() => onStartRename(node.id, node.name)} className={MENU_ITEM_CLS}>
            <Pencil className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
            <span>Rename</span>
          </MenuItem>

          <MenuSub>
            <MenuSubTrigger className={MENU_ITEM_CLS}>
              <FolderOutput className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
              <span>Move to</span>
            </MenuSubTrigger>
            <MenuSubContent className={SUB_CONTENT_CLS}>
              {node.parentId && (
                <MenuItem onClick={() => onMove(node.id, null)} className={MENU_ITEM_CLS}>
                  {isNodeProjectScope ? (
                    <Folder className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
                  ) : (
                    <Library className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
                  )}
                  <span className="truncate">{rootLibraryName}</span>
                </MenuItem>
              )}
              <CollectionTargetSublist
                targets={validReparentTargets}
                allCollections={allCollections}
                MenuItem={MenuItem}
                onSelect={(targetId) => onMove(node.id, targetId)}
                emptyMessage="No other destinations available"
              />
            </MenuSubContent>
          </MenuSub>

          <MenuSub>
            <MenuSubTrigger className={MENU_ITEM_CLS}>
              <Copy className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
              <span>Copy to</span>
            </MenuSubTrigger>
            <MenuSubContent className={SUB_CONTENT_CLS}>
              <MenuItem onClick={() => onCopy(node.id, null)} className={MENU_ITEM_CLS}>
                {isNodeProjectScope ? (
                  <Folder className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
                ) : (
                  <Library className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
                )}
                <span className="truncate">{rootLibraryName}</span>
              </MenuItem>
              <CollectionTargetSublist
                targets={validMoveTargets}
                allCollections={allCollections}
                MenuItem={MenuItem}
                onSelect={(targetId) => onCopy(node.id, targetId)}
                emptyMessage="No other collections available"
              />
            </MenuSubContent>
          </MenuSub>

          <MenuSeparator className="my-1" />
        </>
      )}

      <MenuSub>
        <MenuSubTrigger className={MENU_ITEM_CLS}>
          <Download className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
          <span>Export</span>
        </MenuSubTrigger>
        <MenuSubContent className="w-48 p-1 rounded-md border border-border bg-popover text-popover-foreground text-12 shadow-overlay space-y-0.5 select-none">
          <MenuItem
            className="h-8 justify-between px-2 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted"
            onClick={() => onExportBibtex?.(node.id, node.name)}
          >
            <span>BibTeX</span>
            <span className="font-mono text-11 text-muted-foreground">.bib</span>
          </MenuItem>
          {(
            [
              { fmt: 'ris' as const, label: 'RIS', ext: '.ris' },
              { fmt: 'csl_json' as const, label: 'CSL-JSON', ext: '.json' },
              { fmt: 'csv' as const, label: 'CSV', ext: '.csv' },
              { fmt: 'markdown' as const, label: 'Markdown', ext: '.md' },
            ]
          ).map(({ fmt, label, ext }) => (
            <MenuItem
              key={fmt}
              className="h-8 justify-between px-2 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted"
              onClick={() => void executeExportCollectionFormat(node.id, node.name, nodeSpaceId, fmt)}
            >
              <span>{label}</span>
              <span className="font-mono text-11 text-muted-foreground">{ext}</span>
            </MenuItem>
          ))}
          <MenuSeparator className="my-1" />
          <MenuItem
            className="h-8 justify-between px-2 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted"
            onClick={() => onExportBundle?.(node.id, node.name)}
          >
            <span>Bundle</span>
            <span className="font-mono text-11 text-muted-foreground">.json</span>
          </MenuItem>
        </MenuSubContent>
      </MenuSub>

      {canManageCollections && (
        <>
          <MenuSeparator className="my-1" />

          <MenuItem
            className="group/del h-8 gap-2 px-2 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground hover:text-destructive focus:text-destructive hover:bg-destructive/10 focus:bg-destructive/10 rounded-md outline-none transition-colors"
            onClick={() => onDelete(node.id)}
          >
            <FolderMinus className="size-3.5 text-muted-foreground group-hover/del:text-destructive group-focus/del:text-destructive shrink-0 transition-colors" strokeWidth={1.5} />
            <span>Delete collection</span>
          </MenuItem>

          <MenuItem
            className="h-8 gap-2 px-2 text-12 font-normal whitespace-nowrap cursor-pointer text-destructive focus:text-destructive hover:bg-destructive/10 focus:bg-destructive/10 rounded-md outline-none transition-colors"
            onClick={() => onDeleteWithItems(node.id)}
          >
            <Trash2 className="size-3.5 text-destructive shrink-0" strokeWidth={1.5} />
            <span>Delete collection &amp; items</span>
          </MenuItem>
        </>
      )}
    </>
  );
}

export function CollectionContextMenu({
  node,
  allCollections = [],
  validMoveTargets: propValidMoveTargets,
  canManageCollections = true,
  onCreateSub,
  onStartRename,
  onMove,
  onCopy,
  onExportBibtex,
  onExportBundle,
  onDelete,
  onDeleteWithItems,
}: CollectionContextMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const { isProject: isProjectSpace, spaceId: activeSpaceId } = useActiveLibrarySpace();
  const isNodeProjectScope = isProjectSpace;
  const nodeSpaceId: string =
    node.spaceId || (isNodeProjectScope && activeSpaceId ? activeSpaceId : getCanonicalSpaceId() || '');
  const rootLibraryName = isNodeProjectScope ? 'Project Library' : 'My Library';

  const validMoveTargets = useMemo(() => {
    if (propValidMoveTargets) return propValidMoveTargets;
    if (!isOpen || allCollections.length === 0) return [];
    return getValidMoveTargets(allCollections, node.id);
  }, [isOpen, propValidMoveTargets, allCollections, node.id]);

  const validReparentTargets = useMemo(
    () =>
      propValidMoveTargets
        ? validMoveTargets.filter((target) => target.id !== node.parentId)
        : getValidReparentTargets(allCollections, node.id),
    [allCollections, node.id, node.parentId, propValidMoveTargets, validMoveTargets],
  );

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen} modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost"
          type="button"
          className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-background flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground opacity-0 [@media(hover:none)]:opacity-100 group-hover/node:opacity-100 data-[state=open]:opacity-100 data-[state=open]:bg-background data-[state=open]:border-border data-[state=open]:text-foreground focus-visible:opacity-100 border border-transparent hover:border-border/50 hover:bg-background transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary relative before:absolute before:-inset-2 md:before:hidden"
          onClick={(e) => e.stopPropagation()}
          aria-label={`Options for ${node.name}`}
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
        className="w-52 p-1 rounded-md border border-border bg-popover text-popover-foreground z-50 shadow-overlay space-y-0.5 select-none"
      >
        <CollectionMenuBody
          menu={DROPDOWN_MENU_PRIMITIVES}
          node={node}
          allCollections={allCollections}
          validMoveTargets={validMoveTargets}
          validReparentTargets={validReparentTargets}
          canManageCollections={canManageCollections}
          isNodeProjectScope={isNodeProjectScope}
          nodeSpaceId={nodeSpaceId}
          rootLibraryName={rootLibraryName}
          onCreateSub={onCreateSub}
          onStartRename={onStartRename}
          onMove={onMove}
          onCopy={onCopy}
          onExportBibtex={onExportBibtex}
          onExportBundle={onExportBundle}
          onDelete={onDelete}
          onDeleteWithItems={onDeleteWithItems}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function CollectionRightClickMenu({
  children,
  node,
  allCollections = [],
  validMoveTargets: propValidMoveTargets,
  canManageCollections = true,
  onCreateSub,
  onStartRename,
  onMove,
  onCopy,
  onExportBibtex,
  onExportBundle,
  onDelete,
  onDeleteWithItems,
}: CollectionContextMenuProps & { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const { isProject: isProjectSpace, spaceId: activeSpaceId } = useActiveLibrarySpace();
  const isNodeProjectScope = isProjectSpace;
  const nodeSpaceId: string =
    node.spaceId || (isNodeProjectScope && activeSpaceId ? activeSpaceId : getCanonicalSpaceId() || '');
  const rootLibraryName = isNodeProjectScope ? 'Project Library' : 'My Library';

  const validMoveTargets = useMemo(() => {
    if (propValidMoveTargets) return propValidMoveTargets;
    if (!isOpen || allCollections.length === 0) return [];
    return getValidMoveTargets(allCollections, node.id);
  }, [isOpen, propValidMoveTargets, allCollections, node.id]);

  const validReparentTargets = useMemo(
    () =>
      propValidMoveTargets
        ? validMoveTargets.filter((target) => target.id !== node.parentId)
        : getValidReparentTargets(allCollections, node.id),
    [allCollections, node.id, node.parentId, propValidMoveTargets, validMoveTargets],
  );

  return (
    <ContextMenu onOpenChange={setIsOpen}>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent
        collisionPadding={12}
        onCloseAutoFocus={(e) => e.preventDefault()}
        className="w-52 p-1 rounded-md border border-border bg-popover text-popover-foreground z-50 shadow-overlay space-y-0.5 select-none"
      >
        <CollectionMenuBody
          menu={CONTEXT_MENU_PRIMITIVES}
          node={node}
          allCollections={allCollections}
          validMoveTargets={validMoveTargets}
          validReparentTargets={validReparentTargets}
          canManageCollections={canManageCollections}
          isNodeProjectScope={isNodeProjectScope}
          nodeSpaceId={nodeSpaceId}
          rootLibraryName={rootLibraryName}
          onCreateSub={onCreateSub}
          onStartRename={onStartRename}
          onMove={onMove}
          onCopy={onCopy}
          onExportBibtex={onExportBibtex}
          onExportBundle={onExportBundle}
          onDelete={onDelete}
          onDeleteWithItems={onDeleteWithItems}
        />
      </ContextMenuContent>
    </ContextMenu>
  );
}
