'use client';

import { Input } from '@/shared/components/ui/input';
import { Button } from '@/shared/components/ui/button';
import React, { useCallback, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, SquarePen, X } from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { threadPool } from '../../engine/pool';
import {
  useAiSessions,
  useDeleteAiSession,
  useRenameAiSession,
} from '../../engine/queries';
import { toCompanionSpaceKey, useAiCompanionStore } from '../../engine/shell';
import { SessionHistoryList } from '../shared/SessionHistoryList';

export interface CompanionHistoryProps {
  currentSpaceId?: string | null;
  onNewChat: () => void;
}

export function CompanionHistory({
  currentSpaceId,
  onNewChat,
}: CompanionHistoryProps) {
  const spaceKey = toCompanionSpaceKey(currentSpaceId);
  const activeChatId = useAiCompanionStore(
    (s) => s.activeChatBySpace[spaceKey] ?? null,
  );
  const setActiveChatIdForSpace = useAiCompanionStore(
    (s) => s.setActiveChatIdForSpace,
  );
  const setActiveChatId = useCallback(
    (id: string | null) => {
      setActiveChatIdForSpace(currentSpaceId, id);
    },
    [currentSpaceId, setActiveChatIdForSpace],
  );
  const setHistoryView = useAiCompanionStore((s) => s.setHistoryView);
  const recentsId = useId();
  const querySpaceId = currentSpaceId || null;

  const { data: chats = [], isLoading: loading } = useAiSessions(querySpaceId);
  const renameMutation = useRenameAiSession(querySpaceId);
  const deleteMutation = useDeleteAiSession(querySpaceId);

  const [search, setSearch] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isRecentsOpen, setIsRecentsOpen] = useState(true);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const filteredChats = useMemo(() => {
    if (!search.trim()) return chats;
    const q = search.toLowerCase();
    return chats.filter(
      (c) =>
        (c.title && c.title.toLowerCase().includes(q)) ||
        (c.lastMessage && c.lastMessage.toLowerCase().includes(q)),
    );
  }, [chats, search]);

  const handleOpenSearch = () => {
    setIsSearchOpen(true);
    requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
  };

  const handleSelectChat = (id: string) => {
    setActiveChatId(id);
    setHistoryView(false);
  };

  const handleDelete = async (id: string) => {
    await deleteMutation.mutateAsync(id);
    threadPool.delete(id);
    if (activeChatId === id) {
      setActiveChatId(null);
    }
  };

  const handleRename = async (id: string, title: string) => {
    await renameMutation.mutateAsync({ chatId: id, title });
  };

  return (
    <div className="flex flex-col h-full bg-background select-none overflow-hidden">
      {/* Action Buttons Row */}
      <div className="px-3 pt-2.5 pb-1.5 flex items-center gap-2 shrink-0">
        {isSearchOpen ? (
          <>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="outline" size="icon-md"
                  type="button"
                  onClick={onNewChat}
                  className="size-8 relative before:absolute before:-inset-1.5 md:before:hidden flex items-center justify-center rounded-md border border-border bg-background hover:bg-muted text-foreground/80 hover:text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0"
                  aria-label="New chat"
                >
                  <SquarePen className="size-4 text-foreground/85 shrink-0" aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={4}>
                New chat
              </TooltipContent>
            </Tooltip>

            <div className="flex-1 flex items-center gap-2 h-8 px-2.5 rounded-md border border-border bg-background focus-within:border-primary focus-within:ring-1 focus-within:ring-ring transition-colors">
              <Search
                className="size-4 text-muted-foreground shrink-0 pointer-events-none"
                aria-hidden="true"
              />
              <Input
                ref={searchInputRef}
                type="text"
                aria-label="Search chats"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search"
                className="h-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 w-full bg-transparent text-13 text-foreground placeholder:text-muted-foreground outline-none border-none p-0 focus:ring-0"
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setIsSearchOpen(false);
                    setSearch('');
                  }
                }}
              />
              <Button variant="ghost" size="icon-xs"
                type="button"
                onClick={() => {
                  setIsSearchOpen(false);
                  setSearch('');
                }}
                className="size-4 p-0 hover:bg-transparent relative before:absolute before:-inset-2.5 md:before:hidden flex items-center justify-center rounded text-muted-foreground hover:text-foreground cursor-pointer shrink-0 transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring"
                aria-label="Close search"
              >
                <X className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          </>
        ) : (
          <>
            <Button variant="outline"
              type="button"
              onClick={onNewChat}
              className="flex-1 flex items-center justify-start gap-2 h-8 px-2.5 rounded-md border border-border bg-background hover:bg-muted text-foreground text-13 font-medium transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
              aria-label="New chat"
            >
              <SquarePen className="size-4 text-foreground/85 shrink-0" aria-hidden="true" />
              <span>New chat</span>
            </Button>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="outline" size="icon-md"
                  type="button"
                  onClick={handleOpenSearch}
                  className="size-8 relative before:absolute before:-inset-1.5 md:before:hidden flex items-center justify-center rounded-md border border-border bg-background hover:bg-muted text-foreground/80 hover:text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0"
                  aria-label="Search chats"
                >
                  <Search className="size-4 shrink-0" aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={4}>
                Search chats
              </TooltipContent>
            </Tooltip>
          </>
        )}
      </div>

      {/* Recents Collapsible List */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden px-3 pt-2 select-none">
        <Button variant="ghost"
          type="button"
          aria-expanded={isRecentsOpen}
          aria-controls={isRecentsOpen ? recentsId : undefined}
          onClick={() => setIsRecentsOpen((v) => !v)}
          className="h-auto gap-0 hover:bg-transparent has-[>svg]:px-1 flex items-center justify-between w-full py-1 px-1 rounded-sm text-11 font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer select-none outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <span>Recents</span>
          <ChevronDown
            className={cn(
              'size-3.5 text-muted-foreground transition-transform duration-150 motion-reduce:transition-none',
              !isRecentsOpen && '-rotate-90',
            )}
            aria-hidden="true"
          />
        </Button>

        {isRecentsOpen && (
          <div id={recentsId} className="flex-1 overflow-y-auto mt-1.5 pb-3">
            <SessionHistoryList
              chats={filteredChats}
              activeChatId={activeChatId}
              loading={loading}
              searchQuery={search}
              onSelect={handleSelectChat}
              onRename={handleRename}
              onDelete={handleDelete}
            />
          </div>
        )}
      </div>
    </div>
  );
}
