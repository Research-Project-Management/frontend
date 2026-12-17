'use client';

import React, { useState } from 'react';
import { FileText, MoreHorizontal, RotateCcw, Trash2 } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/components/ui/alert-dialog';
import { formatDate } from '@/shared/lib/utils';
import { usePageActions } from '@/features/pages/hooks/use-page';
import type { Page } from '@/features/pages/types/page.types';
import { Button } from '@/shared/components/ui/button';

interface TrashViewProps {
  pages: Page[];
}

export const TrashView = React.memo(function TrashView({ pages }: TrashViewProps) {
  const { restorePage, purgePage } = usePageActions();
  const [pendingPurge, setPendingPurge] = useState<{ id: string; title: string } | null>(null);

  return (
    <>
      <div className="flex-1 w-full overflow-x-auto select-none pb-8">
        <table className="w-full min-w-[680px] table-fixed text-left border-collapse">
          <colgroup>
            <col />
            <col style={{ width: '200px' }} />
            <col style={{ width: '150px' }} />
            <col style={{ width: '56px' }} />
          </colgroup>
          <thead className="sticky top-0 z-10 bg-canvas select-none">
            <tr className="h-8 text-12 font-medium text-muted-foreground border-b border-border">
              <th className="px-4 h-8 align-middle text-left font-medium text-muted-foreground border-b border-border">
                Page
              </th>
              <th className="px-3 h-8 align-middle text-left font-medium text-muted-foreground border-b border-border">
                Author
              </th>
              <th className="px-3 h-8 align-middle text-left font-medium text-muted-foreground border-b border-border">
                Deleted
              </th>
              <th className="px-4 h-8 align-middle text-right font-medium text-muted-foreground border-b border-border" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {pages.map((page) => (
              <tr key={page.id} className="group h-11 hover:bg-muted/40 transition-colors">
                <td className="px-4 py-0 align-middle min-w-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.5} />
                    <span className="truncate text-13 font-medium text-foreground" title={page.title}>
                      {page.title}
                    </span>
                  </div>
                </td>
                <td className="px-3 py-0 align-middle text-12 text-muted-foreground truncate">
                  {page.author?.name?.trim() || '—'}
                </td>
                <td className="px-3 py-0 align-middle text-12 text-muted-foreground text-left whitespace-nowrap">
                  {page.deletedAt || page.updatedAt
                    ? formatDate(page.deletedAt || page.updatedAt || '')
                    : '—'}
                </td>
                <td className="px-4 py-0 align-middle text-right">
                  <div className="flex items-center justify-end">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon"
                          type="button"
                          aria-label={`Actions for ${page.title}`}
                          className="p-0 relative flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1.5 md:before:hidden"
                        >
                          <MoreHorizontal className="size-4 shrink-0" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-44 bg-popover border-border shadow-overlay">
                        <DropdownMenuItem
                          disabled={restorePage.isPending}
                          onSelect={() => restorePage.mutate(page.id)}
                          className="cursor-pointer gap-2 text-12"
                        >
                          <RotateCcw className="size-3.5 text-muted-foreground" />
                          <span>Restore</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={purgePage.isPending}
                          onSelect={() => setPendingPurge({ id: page.id, title: page.title })}
                          className="cursor-pointer gap-2 text-12 text-destructive focus:text-destructive"
                        >
                          <Trash2 className="size-3.5" />
                          <span>Delete permanently</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <AlertDialog
        open={Boolean(pendingPurge)}
        onOpenChange={(open) => {
          if (!open) setPendingPurge(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete page permanently?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{pendingPurge?.title}&rdquo; and all of its documents and files will be permanently
              removed and cannot be restored.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              size="sm"
              className="h-8 text-xs cursor-pointer"
              onClick={() => {
                if (pendingPurge) {
                  purgePage.mutate(pendingPurge.id);
                  setPendingPurge(null);
                }
              }}
            >
              Delete permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
});
