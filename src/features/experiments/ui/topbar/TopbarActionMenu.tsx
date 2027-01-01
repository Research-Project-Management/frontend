'use client';

import React, { useState } from 'react';
import { BookOpen, FolderPlus, History, KeyRound, Trash2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { useExperimentsUIStore } from '../../core/store/ui.store';
import type { ExperimentsViewId } from '../../types/common.types';

const PRIMARY_BUTTON_CLASS =
  'h-8 px-3 rounded-md cursor-pointer font-medium text-13 shadow-none inline-flex items-center justify-center';

interface TopbarActionMenuProps {
  activeView: ExperimentsViewId;
  selectedGroupId: string | null;
  selectedRunCount: number;
  canEdit: boolean;
  hasTrashItems?: boolean;
  isEmptyingTrash?: boolean;
  onEmptyTrash?: () => void | Promise<unknown>;
}

export function TopbarActionMenu({
  activeView,
  selectedGroupId,
  selectedRunCount,
  canEdit,
  hasTrashItems = false,
  isEmptyingTrash = false,
  onEmptyTrash,
}: TopbarActionMenuProps) {
  const openModal = useExperimentsUIStore((s) => s.openModal);
  const setActiveView = useExperimentsUIStore((s) => s.setActiveView);
  const setSdkGuideOpen = useExperimentsUIStore((s) => s.setSdkGuideOpen);
  const [confirmEmptyOpen, setConfirmEmptyOpen] = useState(false);

  if (activeView === 'trash') {
    if (!canEdit || !onEmptyTrash) return null;
    return (
      <>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!hasTrashItems || isEmptyingTrash}
          onClick={() => setConfirmEmptyOpen(true)}
          className="h-8 px-3 rounded-md font-medium text-13 shadow-none border-border text-foreground hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30 cursor-pointer disabled:opacity-50"
        >
          {isEmptyingTrash ? 'Emptying...' : 'Empty Trash'}
        </Button>

        <ConfirmDeleteDialog
          open={confirmEmptyOpen}
          onOpenChange={setConfirmEmptyOpen}
          title="Empty trash"
          description="All trashed experiment groups and runs will be permanently erased. This action cannot be undone."
          confirmLabel="Empty trash"
          loadingLabel="Emptying..."
          isLoading={isEmptyingTrash}
          icon={<Trash2 className="size-4 shrink-0" strokeWidth={1.5} />}
          onConfirm={async () => {
            await onEmptyTrash();
            setConfirmEmptyOpen(false);
          }}
        />
      </>
    );
  }

  if (activeView === 'compare-runs') {
    return (
      <Button
        type="button"
        size="sm"
        disabled={selectedRunCount < 2}
        onClick={() => openModal('export-latex')}
        className={PRIMARY_BUTTON_CLASS}
      >
        Export LaTeX
      </Button>
    );
  }

  if (!canEdit) {
    return null;
  }

  if (activeView === 'sweeps') {
    return (
      <Button
        type="button"
        size="sm"
        onClick={() =>
          openModal('create-sweep', selectedGroupId ? { experimentId: selectedGroupId } : undefined)
        }
        className={PRIMARY_BUTTON_CLASS}
      >
        New Sweep
      </Button>
    );
  }

  if (activeView === 'artifacts') {
    return (
      <Button
        type="button"
        size="sm"
        onClick={() => openModal('create-artifact')}
        className={PRIMARY_BUTTON_CLASS}
      >
        Register Artifact
      </Button>
    );
  }

  if (activeView === 'protocols') {
    return (
      <Button
        type="button"
        size="sm"
        onClick={() => openModal('create-protocol')}
        className={PRIMARY_BUTTON_CLASS}
      >
        New Protocol
      </Button>
    );
  }

  if (activeView === 'capsules') {
    return (
      <Button
        type="button"
        size="sm"
        onClick={() => openModal('create-capsule')}
        className={PRIMARY_BUTTON_CLASS}
      >
        Package Capsule
      </Button>
    );
  }

  if (activeView === 'tokens') {
    return (
      <Button
        type="button"
        size="sm"
        onClick={() => openModal('issue-token')}
        className={PRIMARY_BUTTON_CLASS}
      >
        Issue Token
      </Button>
    );
  }

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button type="button" size="sm" className={PRIMARY_BUTTON_CLASS}>
          <span>New</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={4}
        collisionPadding={12}
        onCloseAutoFocus={(e) => e.preventDefault()}
        className="w-52 p-1.5 rounded-md border border-border bg-popover text-popover-foreground z-50 shadow-overlay select-none space-y-0.5"
      >
        <DropdownMenuItem
          onClick={() =>
            openModal('log-run', selectedGroupId ? { experimentId: selectedGroupId } : undefined)
          }
          className="h-8 gap-2.5 px-2.5 text-13 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none transition-colors"
        >
          <History className="size-4 text-foreground shrink-0" strokeWidth={1.5} />
          <span>Import historical run</span>
        </DropdownMenuItem>

        <DropdownMenuItem
          onClick={() => openModal('create-group')}
          className="h-8 gap-2.5 px-2.5 text-13 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none transition-colors"
        >
          <FolderPlus className="size-4 text-foreground shrink-0" strokeWidth={1.5} />
          <span>New Experiment</span>
        </DropdownMenuItem>

        <DropdownMenuItem
          onClick={() =>
            openModal('connect-sdk', selectedGroupId ? { experimentId: selectedGroupId } : undefined)
          }
          className="h-8 gap-2.5 px-2.5 text-13 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none transition-colors"
        >
          <KeyRound className="size-4 text-foreground shrink-0" strokeWidth={1.5} />
          <span>Connect SDK</span>
        </DropdownMenuItem>

        <DropdownMenuItem
          onClick={() => {
            setActiveView('tokens');
            setSdkGuideOpen(true);
          }}
          className="h-8 gap-2.5 px-2.5 text-13 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none transition-colors"
        >
          <BookOpen className="size-4 text-foreground shrink-0" strokeWidth={1.5} />
          <span>SDK Guide</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
