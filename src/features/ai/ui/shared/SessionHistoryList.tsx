'use client';

import { Input } from '@/shared/components/ui/input';
import React, { useEffect, useRef, useState } from 'react';
import { Check, MoreVertical, Pencil, Trash2, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { cn } from '@/shared/lib/utils';
import { Skeleton } from '@/shared/components/ui/skeleton';
import type { ChatSession } from '../../types/session';

export interface SessionHistoryListProps {
  chats: readonly ChatSession[];
  activeChatId: string | null;
  loading: boolean;
  searchQuery: string;
  onSelect: (chatId: string) => void;
  onRename: (chatId: string, title: string) => Promise<void>;
  onDelete: (chatId: string) => Promise<void>;
}

export function SessionHistoryList({
  chats,
  activeChatId,
  loading,
  searchQuery,
  onSelect,
  onRename,
  onDelete,
}: SessionHistoryListProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ChatSession | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const editInputRef = useRef<HTMLInputElement>(null);
  const savingRef = useRef(false);

  useEffect(() => {
    if (editingId && editInputRef.current) {
      editInputRef.current.focus();
      editInputRef.current.select();
    }
  }, [editingId]);

  const handleStartRename = (chat: ChatSession) => {
    setEditingId(chat.id);
    setEditTitle(chat.title || '');
  };

  const handleSaveRename = async (chatId: string) => {
    if (savingRef.current || editingId !== chatId) return;
    const trimmed = editTitle.trim();
    if (!trimmed) {
      setEditingId(null);
      return;
    }
    savingRef.current = true;
    setEditingId(null);
    try {
      await onRename(chatId, trimmed);
    } catch (_err) {
      // Error feedback is already emitted by useRenameAiSession onError
    } finally {
      savingRef.current = false;
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    try {
      await onDelete(deleteTarget.id);
    } catch (_err) {
      // Error feedback is already emitted by useDeleteAiSession onError
      return;
    } finally {
      setIsDeleting(false);
    }
    setDeleteTarget(null);
  };

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label="Loading conversations"
        className="space-y-1 py-1"
      >
        {[
          'w-4/5',
          'w-3/5',
          'w-11/12',
          'w-2/3',
        ].map((widthClass, i) => (
          <div key={i} className="flex h-8 items-center px-2">
            <Skeleton className={cn('h-3.5 rounded', widthClass)} />
          </div>
        ))}
      </div>
    );
  }

  if (chats.length === 0) {
    return (
      <div className="py-3 px-2 text-left text-12 text-muted-foreground">
        {searchQuery.trim() ? 'No matching chats' : 'No recent chats'}
      </div>
    );
  }

  return (
    <div className="space-y-0.5">
      {chats.map((chat) => {
        const isActive = activeChatId === chat.id;
        const isEditing = editingId === chat.id;
        const displayTitle = chat.title || 'Untitled chat';

        return (
          <div
            key={chat.id}
            className={cn(
              'group relative flex h-8 items-center gap-1 rounded-md px-1 text-13',
              isActive
                ? 'bg-muted/60 text-foreground font-medium'
                : 'text-foreground hover:text-foreground hover:bg-muted font-normal',
            )}
          >
            {isEditing ? (
              <>
                <Input
                  ref={editInputRef}
                  type="text"
                  aria-label="Rename conversation"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleSaveRename(chat.id);
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      setEditingId(null);
                    }
                  }}
                  onBlur={() => void handleSaveRename(chat.id)}
                  className="py-0 focus-visible:border-primary h-6 flex-1 min-w-0 bg-background px-1.5 text-12 rounded border border-primary focus:outline-none focus-visible:ring-1 focus-visible:ring-ring text-foreground"
                />
                <Button variant="ghost" size="icon-xs"
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => void handleSaveRename(chat.id)}
                  className="size-6 relative before:absolute before:-inset-2 md:before:hidden flex items-center justify-center rounded hover:bg-background/80 text-foreground cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0"
                  aria-label="Save rename"
                  title="Save rename"
                >
                  <Check className="size-3.5 text-success" aria-hidden="true" />
                </Button>
                <Button variant="ghost" size="icon-xs"
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setEditingId(null)}
                  className="size-6 relative before:absolute before:-inset-2 md:before:hidden flex items-center justify-center rounded hover:bg-background/80 text-muted-foreground hover:text-foreground cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0"
                  aria-label="Cancel rename"
                  title="Cancel"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </Button>
              </>
            ) : (
              <>
                <Button variant="ghost"
                  type="button"
                  onClick={() => onSelect(chat.id)}
                  aria-current={isActive ? 'page' : undefined}
                  title={displayTitle}
                  className="block py-0 font-normal text-inherit text-[length:inherit] hover:bg-transparent flex-1 min-w-0 h-full pl-1.5 pr-7 md:pr-1.5 md:group-hover:pr-7 md:group-focus-within:pr-7 md:group-has-[[data-state=open]]:pr-7 text-left truncate rounded-md outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer"
                >
                  {displayTitle}
                </Button>

                <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center shrink-0 opacity-100 md:opacity-0 md:pointer-events-none md:group-hover:opacity-100 md:group-hover:pointer-events-auto md:group-focus-within:opacity-100 md:group-focus-within:pointer-events-auto has-[[data-state=open]]:opacity-100 has-[[data-state=open]]:pointer-events-auto transition-opacity motion-reduce:transition-none">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-xs"
                        type="button"
                        className="size-6 relative before:absolute before:-inset-2 md:before:hidden rounded-md hover:bg-background/80 hover:text-foreground text-muted-foreground flex items-center justify-center cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring"
                        title={`More actions for ${displayTitle}`}
                        aria-label={`More actions for ${displayTitle}`}
                      >
                        <MoreVertical className="size-3.5 shrink-0" aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="end"
                      className="w-36 p-1"
                      onCloseAutoFocus={(e) => {
                        if (editingId === chat.id) {
                          e.preventDefault();
                        }
                      }}
                    >
                      <DropdownMenuItem
                        onClick={() => handleStartRename(chat)}
                        className="flex items-center gap-2 px-2.5 py-1.5 text-12 rounded-sm cursor-pointer"
                      >
                        <Pencil className="size-3.5 text-muted-foreground" aria-hidden="true" />
                        <span>Rename</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => setDeleteTarget(chat)}
                        className="flex items-center gap-2 px-2.5 py-1.5 text-12 rounded-sm text-destructive focus:text-destructive focus:bg-destructive/10 cursor-pointer"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        <span>Delete</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </>
            )}
          </div>
        );
      })}

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !isDeleting) setDeleteTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-15 font-semibold">
              Delete chat?
            </DialogTitle>
            <DialogDescription className="text-13 text-muted-foreground">
              This will permanently delete{' '}
              <span className="font-medium text-foreground">
                {deleteTarget?.title || 'Untitled chat'}
              </span>{' '}
              and its messages. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isDeleting}
              onClick={() => setDeleteTarget(null)}
              className="h-8 text-12 rounded-md cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isDeleting}
              onClick={() => void handleConfirmDelete()}
              className="h-8 text-12 rounded-md cursor-pointer"
            >
              {isDeleting ? 'Deleting…' : 'Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
