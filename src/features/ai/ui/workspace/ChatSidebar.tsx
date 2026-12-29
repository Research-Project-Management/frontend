'use client';

import { Input } from '@/shared/components/ui/input';
import { Button } from '@/shared/components/ui/button';
import React, { useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, PanelLeft, Search, SquarePen, X } from 'lucide-react';
import { useParams, usePathname, useRouter } from 'next/navigation';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { useIsTablet } from '@/shared/hooks/use-media-query';
import { useProjects } from '@/features/projects/shell/hooks/use-project';
import { useSpaceStore } from '@/features/shell/store/space.store';
import { cn } from '@/shared/lib/utils';
import { useActiveAiSpace } from '../../context/space';
import { threadPool } from '../../engine/pool';
import {
  useAiSessions,
  useDeleteAiSession,
  useRenameAiSession,
} from '../../engine/queries';
import { toCompanionSpaceKey, useAiUIStore } from '../../engine/shell';
import { SessionHistoryList } from '../shared/SessionHistoryList';

export function ChatSidebar() {
  const { chatId } = useParams<{ chatId?: string }>();
  const pathname = usePathname();
  const router = useRouter();
  const activeChatId = chatId ?? null;
  const personalHistoryId = useId();

  const { spaceId: activeSpaceId } = useActiveAiSpace();
  const querySpaceId = activeSpaceId || null;
  const { data: chats = [], isLoading: loading } = useAiSessions(querySpaceId);
  const renameMutation = useRenameAiSession(querySpaceId);
  const deleteMutation = useDeleteAiSession(querySpaceId);
  const { projects = [] } = useProjects();
  const setPersonalSpace = useSpaceStore((state) => state.setPersonalSpace);
  const setProjectSpace = useSpaceStore((state) => state.setProjectSpace);

  const isTablet = useIsTablet();
  const toggleSidebar = useAiUIStore((s) => s.toggleSidebar);
  const setSidebarOpen = useAiUIStore((s) => s.setSidebarOpen);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchVisible, setSearchVisible] = useState(false);

  const [isRecentsExpanded, setIsRecentsExpanded] = useState(true);
  const [expandedWorkspaceIds, setExpandedWorkspaceIds] = useState<Set<string>>(() => new Set());
  const searchInputRef = useRef<HTMLInputElement>(null);

  const handleOpenSearch = () => {
    setSearchVisible(true);
    requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
  };

  const handleNewChatForSpace = (spaceId: string | null) => {
    threadPool
      .get(`draft:workspace:${toCompanionSpaceKey(spaceId)}`)
      ?.reset();
    if (spaceId) {
      const project = projects.find((item) => item.spaceId === spaceId);
      if (project) {
        setProjectSpace({
          spaceId: project.spaceId,
          name: project.name || 'Untitled project',
          avatar: project.avatar ?? null,
        });
      }
      router.push(`/ai?project=${encodeURIComponent(spaceId)}`);
    } else {
      setPersonalSpace();
      if (pathname !== '/ai') router.push('/ai');
    }
    if (isTablet) {
      setSidebarOpen(false);
    }
  };

  const handleNewChat = () => handleNewChatForSpace(activeSpaceId);

  const handleSelectChat = (targetChatId: string) => {
    router.push(`/ai/${targetChatId}`);
    if (isTablet) {
      setSidebarOpen(false);
    }
  };

  const handleToggleProject = (spaceId: string) => {
    setExpandedWorkspaceIds((current) => {
      const next = new Set(current);
      if (next.has(spaceId)) next.delete(spaceId);
      else next.add(spaceId);
      return next;
    });
  };

  const toggleWorkspace = (workspaceId: string) => {
    setExpandedWorkspaceIds((current) => {
      const next = new Set(current);
      if (next.has(workspaceId)) next.delete(workspaceId);
      else next.add(workspaceId);
      return next;
    });
  };

  const handleRenameChat = async (targetChatId: string, title: string) => {
    await renameMutation.mutateAsync({ chatId: targetChatId, title });
  };

  const handleDeleteChat = async (targetChatId: string) => {
    await deleteMutation.mutateAsync(targetChatId);
    threadPool.delete(targetChatId);
    if (activeChatId === targetChatId) {
      router.push('/ai');
    }
  };

  const filteredChats = useMemo(() => {
    if (!searchQuery.trim()) return chats;
    const q = searchQuery.toLowerCase();
    return chats.filter(
      (c) =>
        (c.title && c.title.toLowerCase().includes(q)) ||
        (c.lastMessage && c.lastMessage.toLowerCase().includes(q)),
    );
  }, [chats, searchQuery]);

  const activeProjects = useMemo(
    () => projects.filter((project) => !project.isArchived),
    [projects],
  );

  return (
    <aside
      aria-label="AI conversations"
      className="fixed inset-y-0 left-0 z-50 lg:relative lg:inset-auto lg:z-auto w-60 max-w-[calc(100vw-3rem)] shrink-0 h-full border-r border-border bg-background shadow-raised-200 lg:shadow-none flex flex-col overflow-hidden select-none"
    >
      {/* Header */}
      <div className="h-11 px-3 flex items-center justify-between">
        <span className="text-13 font-semibold tracking-tight text-foreground">
          AI Assistant
        </span>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-md"
              type="button"
              onClick={toggleSidebar}
              className="size-8 relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
              aria-label="Collapse sidebar"
            >
              <PanelLeft className="size-4 shrink-0" aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right" className="text-12">
            Collapse sidebar
          </TooltipContent>
        </Tooltip>
      </div>

      {/* Action Row: New Chat + Search */}
      <div className="px-3 py-1.5 flex items-center gap-2">
        {!isSearchVisible ? (
          <>
            <div className="group flex-1 flex items-center h-8 rounded-md border border-border bg-background overflow-hidden transition-colors hover:bg-muted">
              <Button
                variant="ghost"
                type="button"
                onClick={handleNewChat}
                className="flex-1 h-full justify-start gap-2 rounded-none border-0 bg-transparent px-2.5 text-foreground text-13 font-medium hover:bg-transparent cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <SquarePen className="size-4 text-foreground/85 shrink-0" aria-hidden="true" />
                <span>New chat</span>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    type="button"
                    className="size-8 shrink-0 rounded-none bg-transparent p-0 text-muted-foreground hover:bg-transparent hover:text-foreground cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    aria-label="Choose workspace for new chat"
                  >
                    <ChevronDown className="size-3.5" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-48">
                  <DropdownMenuItem onSelect={() => handleNewChatForSpace(null)}>
                    Personal
                  </DropdownMenuItem>
                  {activeProjects.map((project) => (
                    <DropdownMenuItem
                      key={project.id}
                      onSelect={() => handleNewChatForSpace(project.id)}
                    >
                      {project.name || 'Untitled project'}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="outline" size="icon-md"
                  type="button"
                  onClick={handleOpenSearch}
                  className="size-8 relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden flex items-center justify-center rounded-md border border-border bg-background hover:bg-muted text-foreground/80 hover:text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0"
                  aria-label="Search conversations"
                >
                  <Search className="size-4 shrink-0" aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="text-12">
                Search
              </TooltipContent>
            </Tooltip>
          </>
        ) : (
          <>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="outline" size="icon-md"
                  type="button"
                  onClick={handleNewChat}
                  className="size-8 relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden flex items-center justify-center rounded-md border border-border bg-background hover:bg-muted text-foreground/80 hover:text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0"
                  aria-label="New chat"
                >
                  <SquarePen className="size-4 text-foreground/85 shrink-0" aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="text-12">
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
                aria-label="Search conversations"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setSearchQuery('');
                    setSearchVisible(false);
                  }
                }}
                placeholder="Search"
                className="h-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 w-full bg-transparent text-13 text-foreground placeholder:text-muted-foreground outline-none border-none p-0 focus:ring-0"
              />
              <Button variant="ghost" size="icon-xs"
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchVisible(false);
                }}
                className="size-4 p-0 hover:bg-transparent relative before:absolute before:-inset-2.5 [@media(pointer:fine)]:before:hidden flex items-center justify-center rounded text-muted-foreground hover:text-foreground cursor-pointer shrink-0 transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring"
                aria-label="Close search"
              >
                <X className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          </>
        )}
      </div>

      <div className="flex-1 min-h-0 flex flex-col overflow-hidden px-3 pt-2">
        <Button
          variant="ghost"
          type="button"
          onClick={() => setIsRecentsExpanded((current) => !current)}
          className="group h-8 w-full justify-between rounded-md px-1 text-13 font-normal text-foreground hover:bg-muted cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring transition-colors shrink-0"
          aria-expanded={isRecentsExpanded}
          aria-controls={personalHistoryId}
        >
          <span>Recents</span>
          <ChevronDown
            className={cn(
              'size-3.5 text-muted-foreground opacity-50 group-hover:opacity-100 transition-[transform,opacity] duration-150 motion-reduce:transition-none',
              !isRecentsExpanded && '-rotate-90',
            )}
            aria-hidden="true"
          />
        </Button>

        {isRecentsExpanded && (
          <div id={personalHistoryId} className="flex-1 overflow-y-auto mt-1 pb-3">
            <SessionHistoryList
              chats={filteredChats}
              activeChatId={activeChatId}
              loading={loading}
              searchQuery={searchQuery}
              onSelect={handleSelectChat}
              onRename={handleRenameChat}
              onDelete={handleDeleteChat}
            />
          </div>
        )}
      </div>
    </aside>
  );
}

export default ChatSidebar;
