'use client';

import { useState, useMemo } from 'react';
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
} from 'lucide-react';
import { useActiveLibrarySpace } from '@/features/library/core/coordinator/navigation.coordinator';
import {
  type TreeNode,
  getValidMoveTargets,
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
import { executeExportCollectionFormat } from '@/features/library/core/coordinator/citation.coordinator';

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
  const isNodeProjectScope =
    Boolean(node.projectId) || (node.projectId === undefined && isProjectSpace);
  const nodeSpaceId: string =
    node.projectId || (isNodeProjectScope && activeSpaceId ? activeSpaceId : 'user');
  const rootLibraryName = isNodeProjectScope ? 'Project Library' : 'My Library';

  const validMoveTargets = useMemo(() => {
    if (propValidMoveTargets) return propValidMoveTargets;
    if (!isOpen || allCollections.length === 0) return [];
    return getValidMoveTargets(allCollections, node.id);
  }, [isOpen, propValidMoveTargets, allCollections, node.id]);

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen} modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground opacity-0 [@media(hover:none)]:opacity-100 group-hover/node:opacity-100 data-[state=open]:opacity-100 data-[state=open]:bg-background data-[state=open]:border-border data-[state=open]:text-foreground focus-visible:opacity-100 border border-transparent hover:border-border/50 hover:bg-background transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary relative before:absolute before:-inset-2 md:before:hidden"
          onClick={(e) => e.stopPropagation()}
          aria-label={`Options for ${node.name}`}
        >
          <MoreVertical className="size-3.5 shrink-0" strokeWidth={1.5} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="bottom"
        align="end"
        sideOffset={4}
        collisionPadding={12}
        onCloseAutoFocus={(e) => e.preventDefault()}
        className="w-52 p-1 rounded-md border border-border bg-popover text-popover-foreground z-50 shadow-overlay space-y-0.5 select-none"
      >
        {canManageCollections && (
          <>
            <DropdownMenuItem
              onClick={() => onCreateSub(node.id, node.name)}
              className="h-8 gap-2 px-2 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none transition-colors"
            >
              <FolderPlus className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
              <span>New subcollection</span>
            </DropdownMenuItem>

            <DropdownMenuItem
              onClick={() => onStartRename(node.id, node.name)}
              className="h-8 gap-2 px-2 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none transition-colors"
            >
              <Pencil className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
              <span>Rename</span>
            </DropdownMenuItem>

            <DropdownMenuSub>
              <DropdownMenuSubTrigger className="h-8 gap-2 px-2 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none transition-colors">
                <FolderOutput className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
                <span>Move to</span>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-52 p-1 rounded-md border border-border bg-popover text-popover-foreground text-12 shadow-overlay space-y-0.5 select-none">
                <DropdownMenuItem
                  onClick={() => onMove(node.id, null)}
                  className="h-8 gap-2 px-2 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none transition-colors"
                >
                  {isNodeProjectScope ? (
                    <Folder className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
                  ) : (
                    <Library className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
                  )}
                  <span className="truncate">{rootLibraryName}</span>
                </DropdownMenuItem>
                {validMoveTargets.map((target) => (
                  <DropdownMenuItem
                    key={target.id}
                    onClick={() => onMove(node.id, target.id)}
                    className="h-8 gap-2 px-2 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none transition-colors"
                  >
                    <Folder className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
                    <span className="truncate">{target.name}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>

            <DropdownMenuSub>
              <DropdownMenuSubTrigger className="h-8 gap-2 px-2 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none transition-colors">
                <Copy className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
                <span>Copy to</span>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-52 p-1 rounded-md border border-border bg-popover text-popover-foreground text-12 shadow-overlay space-y-0.5 select-none">
                <DropdownMenuItem
                  onClick={() => onCopy(node.id, null)}
                  className="h-8 gap-2 px-2 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none transition-colors"
                >
                  {isNodeProjectScope ? (
                    <Folder className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
                  ) : (
                    <Library className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
                  )}
                  <span className="truncate">{rootLibraryName}</span>
                </DropdownMenuItem>
                {validMoveTargets.map((target) => (
                  <DropdownMenuItem
                    key={target.id}
                    onClick={() => onCopy(node.id, target.id)}
                    className="h-8 gap-2 px-2 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none transition-colors"
                  >
                    <Folder className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
                    <span className="truncate">{target.name}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          </>
        )}

        <DropdownMenuSub>
          <DropdownMenuSubTrigger className="h-8 gap-2 px-2 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none transition-colors">
            <Download className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
            <span>Export</span>
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-48 p-1 rounded-md border border-border bg-popover text-popover-foreground text-12 shadow-overlay space-y-0.5 select-none">
            <DropdownMenuItem
              className="h-8 justify-between px-2 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted"
              onClick={() => onExportBibtex?.(node.id, node.name)}
            >
              <span>BibTeX</span>
              <span className="font-mono text-11 text-muted-foreground">.bib</span>
            </DropdownMenuItem>
            {(
              [
                { fmt: 'ris' as const, label: 'RIS', ext: '.ris' },
                { fmt: 'csl_json' as const, label: 'CSL-JSON', ext: '.json' },
                { fmt: 'csv' as const, label: 'CSV', ext: '.csv' },
                { fmt: 'markdown' as const, label: 'Markdown', ext: '.md' },
              ]
            ).map(({ fmt, label, ext }) => (
              <DropdownMenuItem
                key={fmt}
                className="h-8 justify-between px-2 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted"
                onClick={() => void executeExportCollectionFormat(node.id, node.name, nodeSpaceId, fmt)}
              >
                <span>{label}</span>
                <span className="font-mono text-11 text-muted-foreground">{ext}</span>
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator className="my-1" />
            <DropdownMenuItem
              className="h-8 justify-between px-2 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted"
              onClick={() => onExportBundle?.(node.id, node.name)}
            >
              <span>Bundle</span>
              <span className="font-mono text-11 text-muted-foreground">.json</span>
            </DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>

        {canManageCollections && (
          <>
            <DropdownMenuSeparator className="my-1" />

            <DropdownMenuItem
              className="group/del h-8 gap-2 px-2 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground hover:text-destructive focus:text-destructive hover:bg-destructive/10 focus:bg-destructive/10 rounded-md outline-none transition-colors"
              onClick={() => onDelete(node.id)}
            >
              <FolderMinus className="size-3.5 text-muted-foreground group-hover/del:text-destructive group-focus/del:text-destructive shrink-0 transition-colors" strokeWidth={1.5} />
              <span>Delete collection</span>
            </DropdownMenuItem>

            <DropdownMenuItem
              className="h-8 gap-2 px-2 text-12 font-normal whitespace-nowrap cursor-pointer text-destructive focus:text-destructive hover:bg-destructive/10 focus:bg-destructive/10 rounded-md outline-none transition-colors"
              onClick={() => onDeleteWithItems(node.id)}
            >
              <Trash2 className="size-3.5 text-destructive shrink-0" strokeWidth={1.5} />
              <span>Delete collection &amp; items</span>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
