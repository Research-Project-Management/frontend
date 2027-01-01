'use client';

import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  FlaskConical,
  Folder,
  FolderPlus,
  MoreVertical,
  Pencil,
  History,
  Trash2,
} from 'lucide-react';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/shared/components/ui/context-menu';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { useExperimentsUIStore } from '../../core/store/ui.store';
import { filterGroups } from '../../core/view-models/group.vm';
import type { ExperimentItem } from '../../types/group.types';

import { Button } from '@/shared/components/ui/button';
interface GroupNavSectionProps {
  spaceName: string;
  groups: ExperimentItem[];
  searchQuery: string;
  canEdit: boolean;
  onItemSelected?: () => void;
  children?: React.ReactNode;
}

export function GroupNavSection({
  spaceName,
  groups,
  searchQuery,
  canEdit,
  onItemSelected,
  children,
}: GroupNavSectionProps) {
  const activeView = useExperimentsUIStore((s) => s.activeView);
  const setActiveView = useExperimentsUIStore((s) => s.setActiveView);
  const selectedGroupId = useExperimentsUIStore((s) => s.selectedGroupId);
  const setSelectedGroupId = useExperimentsUIStore((s) => s.setSelectedGroupId);
  const openModal = useExperimentsUIStore((s) => s.openModal);

  const [isExpanded, setIsExpanded] = useState(true);

  const visibleGroups = useMemo(
    () => filterGroups(groups, searchQuery),
    [groups, searchQuery],
  );

  const isRootActive = activeView === 'all-runs' && !selectedGroupId;
  const displayLabel = spaceName === 'Personal' ? 'My Experiments' : spaceName;

  const selectRoot = () => {
    setSelectedGroupId(null);
    setActiveView('all-runs');
    onItemSelected?.();
  };

  const selectGroup = (groupId: string) => {
    setSelectedGroupId(groupId);
    setActiveView('all-runs');
    onItemSelected?.();
  };

  return (
    <div className="flex flex-col gap-0.5 w-full">
      {/* Root Space Row */}
      <div className="relative group/root flex items-center w-full">
        <ContextMenu>
          <ContextMenuTrigger asChild>
            <Button variant="ghost"
              type="button"
              onClick={selectRoot}
              className={cn(
                'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit justify-start has-[>svg]:pl-2.5 has-[>svg]:pr-8',
                'relative flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 pr-8 text-13 leading-5 outline-none select-none cursor-pointer text-left focus-visible:ring-1 focus-visible:ring-primary',
                isRootActive
                  ? 'bg-muted text-foreground font-medium'
                  : 'text-foreground hover:bg-muted group-hover/root:bg-muted font-normal',
              )}
            >
              <FlaskConical className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
              <span className="min-w-0 truncate flex-1 tracking-tight text-foreground">
                {displayLabel}
              </span>
            </Button>
          </ContextMenuTrigger>

          {canEdit && (
            <ContextMenuContent
              collisionPadding={12}
              className="w-48 p-1.5 rounded-md border border-border bg-popover text-popover-foreground shadow-overlay select-none space-y-0.5"
            >
              <ContextMenuItem
                onClick={() => openModal('create-group')}
                className="h-8 gap-2.5 px-2.5 text-13 font-normal cursor-pointer rounded-md hover:bg-muted focus:bg-muted"
              >
                <FolderPlus className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                <span>New Group...</span>
              </ContextMenuItem>
              <ContextMenuItem
                onClick={() => openModal('log-run')}
                className="h-8 gap-2.5 px-2.5 text-13 font-normal cursor-pointer rounded-md hover:bg-muted focus:bg-muted"
              >
                <History className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                <span>Import historical run...</span>
              </ContextMenuItem>
            </ContextMenuContent>
          )}
        </ContextMenu>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-xs"
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsExpanded((v) => !v);
              }}
              aria-label={isExpanded ? 'Collapse' : 'Expand'}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 z-20 flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground border border-transparent hover:border-border/50 hover:bg-background cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary before:absolute before:-inset-2 md:before:hidden"
            >
              <ChevronRight
                className={cn(
                  'size-3.5 transition-transform duration-150 shrink-0',
                  isExpanded && 'rotate-90',
                )}
                strokeWidth={1.5}
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" align="start" sideOffset={6}>
            {isExpanded ? 'Collapse' : 'Expand'}
          </TooltipContent>
        </Tooltip>
      </div>

      {/* Nested Groups & Views — zero horizontal lines, pure gap-0.5 rhythm */}
      {isExpanded && (
        <div className="flex flex-col gap-0.5 w-full">
          {visibleGroups.length === 0 && searchQuery.trim() ? (
            <div className="pl-6 pr-2.5 py-1.5 text-12 text-muted-foreground">
              No matching groups
            </div>
          ) : (
            visibleGroups.map((group) => {
              const isSelected = activeView === 'all-runs' && selectedGroupId === group.id;

              const rowButton = (
                <Button variant="ghost"
                  type="button"
                  onClick={() => selectGroup(group.id)}
                  className={cn(
                    'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit justify-start has-[>svg]:pl-6 has-[>svg]:pr-8', 'relative flex h-8 w-full items-center gap-2.5 rounded-md pl-6 pr-8 text-13 leading-5 outline-none select-none cursor-pointer text-left focus-visible:ring-1 focus-visible:ring-primary',
                    isSelected
                      ? 'bg-muted text-foreground font-medium'
                      : 'text-foreground hover:bg-muted group-hover/row:bg-muted font-normal',
                  )}
                >
                  <Folder className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
                  <span className="min-w-0 flex-1 truncate tracking-tight text-foreground">
                    {group.name}
                  </span>
                </Button>
              );

              return (
                <div key={group.id} className="group/row relative flex items-center w-full">
                  <ContextMenu>
                    <ContextMenuTrigger asChild>{rowButton}</ContextMenuTrigger>
                    {canEdit && (
                      <ContextMenuContent
                        collisionPadding={12}
                        className="w-48 p-1.5 rounded-md border border-border bg-popover text-popover-foreground shadow-overlay select-none space-y-0.5"
                      >
                        <ContextMenuItem
                          onClick={() => openModal('log-run', { experimentId: group.id })}
                          className="h-8 gap-2.5 px-2.5 text-13 font-normal cursor-pointer rounded-md hover:bg-muted"
                        >
                          <History className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                          <span>Import historical run...</span>
                        </ContextMenuItem>
                        <ContextMenuItem
                          onClick={() =>
                            openModal('rename-group', {
                              groupId: group.id,
                              code: group.code,
                              name: group.name,
                              domain: group.domain,
                              hypothesis: group.hypothesis,
                              conclusionStatus: group.conclusionStatus,
                              conclusionSummary: group.conclusionSummary,
                              protocolId: group.protocolId,
                              paperRefId: group.paperRefId,
                            })
                          }
                          className="h-8 gap-2.5 px-2.5 text-13 font-normal cursor-pointer rounded-md hover:bg-muted"
                        >
                          <Pencil className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                          <span>Edit Group...</span>
                        </ContextMenuItem>
                        <ContextMenuSeparator className="my-1" />
                        <ContextMenuItem
                          onClick={() =>
                            openModal('delete-group', {
                              groupId: group.id,
                              code: group.code,
                              name: group.name,
                            })
                          }
                          className="h-8 gap-2.5 px-2.5 text-13 font-normal cursor-pointer text-destructive focus:text-destructive hover:bg-destructive/10 focus:bg-destructive/10 rounded-md"
                        >
                          <Trash2 className="size-3.5 text-destructive shrink-0" strokeWidth={1.5} />
                          <span>Delete Group</span>
                        </ContextMenuItem>
                      </ContextMenuContent>
                    )}
                  </ContextMenu>

                  {canEdit && (
                    <DropdownMenu modal={false}>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-xs"
                          type="button"
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`Options for ${group.name}`}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 z-20 flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-background border border-transparent hover:border-border/50 opacity-0 [@media(hover:none)]:opacity-100 group-hover/row:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 transition-opacity cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary before:absolute before:-inset-2 md:before:hidden"
                        >
                          <MoreVertical className="size-3.5 shrink-0" strokeWidth={1.5} />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        sideOffset={4}
                        className="w-48 p-1.5 rounded-md border border-border bg-popover text-popover-foreground shadow-overlay select-none space-y-0.5"
                      >
                        <DropdownMenuItem
                          onClick={() => openModal('log-run', { experimentId: group.id })}
                          className="h-8 gap-2.5 px-2.5 text-13 font-normal cursor-pointer rounded-md hover:bg-muted"
                        >
                          <History className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                          <span>Import historical run...</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() =>
                            openModal('rename-group', {
                              groupId: group.id,
                              code: group.code,
                              name: group.name,
                              domain: group.domain,
                              hypothesis: group.hypothesis,
                              conclusionStatus: group.conclusionStatus,
                              conclusionSummary: group.conclusionSummary,
                              protocolId: group.protocolId,
                              paperRefId: group.paperRefId,
                            })
                          }
                          className="h-8 gap-2.5 px-2.5 text-13 font-normal cursor-pointer rounded-md hover:bg-muted"
                        >
                          <Pencil className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                          <span>Edit Group...</span>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator className="my-1" />
                        <DropdownMenuItem
                          onClick={() =>
                            openModal('delete-group', {
                              groupId: group.id,
                              code: group.code,
                              name: group.name,
                            })
                          }
                          className="h-8 gap-2.5 px-2.5 text-13 font-normal cursor-pointer text-destructive focus:text-destructive hover:bg-destructive/10 focus:bg-destructive/10 rounded-md"
                        >
                          <Trash2 className="size-3.5 text-destructive shrink-0" strokeWidth={1.5} />
                          <span>Delete Group</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              );
            })
          )}

          {children}
        </div>
      )}
    </div>
  );
}
