'use client';

/**
 * EditingModeDropdown.tsx
 *
 * Canonical Editing Mode Switcher in Top-Right Corner.
 * Supports Editing, Reviewing (track changes), and Viewing session modes.
 * Location: `features/editor/core/shell/topbar/EditingModeDropdown.tsx`
 */

import React from 'react';
import { Pen, MessageSquare, Eye, Check, ChevronDown } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { cn } from '@/shared/lib/utils';
import { useEffectiveSessionMode, usePageStore } from '@/features/editor/core/store/editor.store';
import {
  transitionEditorSessionMode,
  type UserModeIntent,
} from '@/features/editor/core/store/settings.store';
import { useWorkspaceStore } from '@/features/editor/core/store/workspace.store';
import {
  deriveServerPermissionGrant,
  getSessionModeLabel,
  getSessionModeTooltip,
  isServerGrantEditable,
} from '@/features/editor/domain/permissions/editing-capability.policy';
import { Button } from '@/shared/components/ui/button';

export function EditingModeDropdown() {
  const effectiveSession = useEffectiveSessionMode();
  const permissions = usePageStore((s) => s.permissions);
  const canEdit = isServerGrantEditable(deriveServerPermissionGrant(permissions));
  const selectActivityTab = useWorkspaceStore((s) => s.selectActivityTab);

  const currentMode = effectiveSession.mode;

  const handleSelectMode = (mode: UserModeIntent) => {
    transitionEditorSessionMode(mode, {
      onEnterReviewing: () => selectActivityTab('review'),
    });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost"
          type="button"
          title={getSessionModeTooltip(currentMode)}
          aria-label={`Editing mode: ${getSessionModeLabel(currentMode)}`}
          className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-1.5 text-inherit whitespace-normal flex items-center gap-1 h-7 px-1.5 rounded-md text-xs font-medium text-foreground/80 hover:text-foreground hover:bg-sidebar-hover data-[state=open]:bg-sidebar-accent data-[state=open]:text-foreground duration-0 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring select-none"
        >
          {currentMode === 'viewing' ? (
            <Eye className="size-3.5 shrink-0 text-foreground" />
          ) : currentMode === 'reviewing' ? (
            <MessageSquare className="size-3.5 shrink-0 text-foreground" />
          ) : (
            <Pen className="size-3.5 shrink-0 text-foreground" />
          )}

          <ChevronDown className="size-3 opacity-60 shrink-0" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        sideOffset={6}
        className="w-56 p-1 text-xs bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md z-50 select-none"
      >
        <DropdownMenuItem
          disabled={!canEdit}
          onClick={() => handleSelectMode('editing')}
          className={cn(
            'flex items-center justify-between gap-3 px-2.5 py-2 rounded-sm cursor-pointer transition-colors whitespace-normal',
            currentMode === 'editing' ? 'bg-muted font-medium' : 'hover:bg-muted',
          )}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <Pen className="size-3.5 shrink-0 text-foreground mt-0.5" />
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-medium text-foreground leading-tight">Editing</span>
              <span className="text-11 text-muted-foreground font-normal leading-snug mt-0.5">
                Edit directly
              </span>
            </div>
          </div>
          {currentMode === 'editing' && <Check className="size-3.5 shrink-0 text-foreground" />}
        </DropdownMenuItem>

        <DropdownMenuItem
          disabled={!canEdit}
          onClick={() => handleSelectMode('reviewing')}
          className={cn(
            'flex items-center justify-between gap-3 px-2.5 py-2 rounded-sm cursor-pointer transition-colors whitespace-normal',
            currentMode === 'reviewing' ? 'bg-muted font-medium' : 'hover:bg-muted',
          )}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <MessageSquare className="size-3.5 shrink-0 text-foreground mt-0.5" />
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-medium text-foreground leading-tight">Reviewing</span>
              <span className="text-11 text-muted-foreground font-normal leading-snug mt-0.5">
                Track changes & comment
              </span>
            </div>
          </div>
          {currentMode === 'reviewing' && <Check className="size-3.5 shrink-0 text-foreground" />}
        </DropdownMenuItem>

        <DropdownMenuItem
          onClick={() => handleSelectMode('viewing')}
          className={cn(
            'flex items-center justify-between gap-3 px-2.5 py-2 rounded-sm cursor-pointer transition-colors whitespace-normal',
            currentMode === 'viewing' ? 'bg-muted font-medium' : 'hover:bg-muted',
          )}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <Eye className="size-3.5 shrink-0 text-foreground mt-0.5" />
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-medium text-foreground leading-tight">Viewing</span>
              <span className="text-11 text-muted-foreground font-normal leading-snug mt-0.5">
                Read only
              </span>
            </div>
          </div>
          {currentMode === 'viewing' && <Check className="size-3.5 shrink-0 text-foreground" />}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default EditingModeDropdown;
