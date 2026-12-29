'use client';
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  X,
  Maximize2,
  ArrowLeft,
  Search,
  Hash,
  UserPlus,
  MessageSquare,
} from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useConversations, useChatBadgeCounts } from '../hooks/use-chat-queries';
import { ConversationItem } from '../types/chat.types';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { FloatingConversationView } from './FloatingConversationView';
import { useChatStore } from '../store/chat.store';
import { useAiCompanionStore } from '@/features/ai/engine/shell';
import { useIsMobile } from '@/shared/hooks/use-media-query';
function isDedicatedAiOrEditorRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  if (pathname === '/ai' || pathname.startsWith('/ai/') || pathname === '/chat') return true;
  if (/^\/pages\/[^/]+(\/|$)/.test(pathname)) return true;
  return /^\/spaces\/[^/]+\/(?:pages\/[^/]+|drafts\/[^/]+|editor|preview)(\/|$)/.test(pathname);
}

const QUICK_CHAT_EMOJIS = ['👍', '❤️', '😂', '🎉', '🔥', '💡', '🚀', '👀', '✨', '👏'];
export default function FloatingChatWidget({
  side = 'right',
  embedded = false,
  spaceId,
}: { side?: 'left' | 'right'; embedded?: boolean; spaceId?: string | null } = {}) {
  const pathname = usePathname();
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const aiDrawerOpen = useAiCompanionStore((s) => s.isOpen);
  const aiDrawerWidth = useAiCompanionStore((s) => s.width);
  const isAiDrawerVisible = aiDrawerOpen && !isDedicatedAiOrEditorRoute(pathname);
  const { isFloatingChatOpen, setFloatingChatOpen } = useChatStore();
  const isOpen = isFloatingChatOpen;
  const setIsOpen = setFloatingChatOpen;
  const [selectedConversation, setSelectedConversation] = useState<ConversationItem | null>(null);
  const [filterTab, setFilterTab] = useState<'inbox' | 'channels'>('inbox');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const routeSpaceId = pathname?.match(/^\/spaces\/([^/]+)/)?.[1] ?? null;
  const currentSpaceId = spaceId ?? routeSpaceId;
  useEffect(() => {
    setFilterTab(currentSpaceId ? 'channels' : 'inbox');
    setSelectedConversation(null);
  }, [currentSpaceId]);
  const expandSearch = () => {
    if (!isSearchExpanded) {
      setIsSearchExpanded(true);
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
  };
  const handleClearSearch = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSearchQuery('');
    setIsSearchExpanded(false);
  };
  const { data: conversationsData } = useConversations(currentSpaceId);
  const { totalUnreadMessages, pendingFriendRequests, totalBadgeCount } =
    useChatBadgeCounts();
  // Group conversations
  const allConversations = useMemo(() => {
    const directs = conversationsData?.directs || [];
    const groups = conversationsData?.groups || [];
    const projectChannels = conversationsData?.projectChannels || [];
    return { directs, groups, projectChannels };
  }, [conversationsData]);
  const isSpaceScoped = Boolean(currentSpaceId);
  const currentSpaceName = allConversations.projectChannels.find(
    (conversation) => conversation.spaceId === currentSpaceId,
  )?.spaceName;
  // Filtered list
  const filteredList = useMemo(() => {
    const items: ConversationItem[] = filterTab === 'inbox'
      ? [...allConversations.directs, ...allConversations.groups]
          : allConversations.projectChannels.filter(
          (conversation) => !isSpaceScoped || conversation.spaceId === currentSpaceId,
        );
    const q = searchQuery.toLowerCase().trim();
    if (!q) return items;
    return items.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.lastMessageSnippet && c.lastMessageSnippet.toLowerCase().includes(q)) ||
        (c.spaceName && c.spaceName.toLowerCase().includes(q)),
    );
  }, [allConversations, filterTab, searchQuery, isSpaceScoped, currentSpaceId]);
  const activeConversation = isSpaceScoped
    ? filteredList.find((conversation) => conversation.id === selectedConversation?.id) ?? null
    : selectedConversation;
  // If on the full /chat page, do not render the floating widget
  if (pathname === '/chat' || pathname.startsWith('/chat/')) {
    return null;
  }
  return (
    <>
      {/* ── 1. Floating Chat Window (Messenger Popover or Embedded Sidebar) ── */}
      {(embedded || isOpen) && (
        <div
          role={embedded ? 'region' : 'dialog'}
          aria-label="Quick Chat"
          style={
            !embedded && side === 'right' && !isMobile
              ? {
                  right: isAiDrawerVisible
                    ? `min(${aiDrawerWidth + 24}px, calc(100vw - min(350px, 100vw - 1.5rem) - 0.75rem))`
                    : '20px',
                }
              : undefined
          }
          className={cn(
            embedded
              ? 'h-full w-full flex flex-col overflow-hidden'
              : cn(
                  'fixed z-50 w-[min(350px,calc(100vw-1.5rem))] h-[480px] max-h-[calc(100dvh-5.5rem)] rounded-md border border-border bg-background shadow-raised-200 flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-150',
                  side === 'left'
                    ? 'left-3 bottom-3 md:left-[56px] md:bottom-4'
                    : 'bottom-[72px] right-3 md:bottom-[76px]',
                ),
          )}
        >
          {/* Header */}
          <div className={cn(
            embedded ? 'h-9 px-3' : 'h-11 px-2.5 bg-background',
            'flex items-center justify-between shrink-0 select-none',
            activeConversation || isSpaceScoped ? 'border-b border-border' : ''
          )}>
            {activeConversation ? (
              <div className="flex items-center gap-2 min-w-0">
                <Tooltip delayDuration={150}>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
                      onClick={() => setSelectedConversation(null)}
                      aria-label="Back to conversations"
                    >
                      <ArrowLeft className="size-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">Back to conversations</TooltipContent>
                </Tooltip>
                <div className="flex items-center gap-1.5 min-w-0">
                  {activeConversation.type === 'project_channel' ? (
                    <Hash className="size-3.5 text-foreground shrink-0" />
                  ) : (
                    <Avatar className="size-6 shrink-0">
                      <AvatarImage src={activeConversation.avatar || activeConversation.otherUser?.avatar || undefined} />
                      <AvatarFallback className="text-11 font-medium bg-muted text-foreground">
                        {activeConversation.name.slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  )}
                  <span className="text-13 font-semibold text-foreground truncate max-w-[160px]">
                    {activeConversation.name}
                  </span>
                </div>
              </div>
            ) : isSearchExpanded || searchQuery ? (
              <div className="relative flex items-center w-full h-8 rounded-md border border-border bg-background overflow-hidden font-normal text-13">
                <Search
                  className="absolute top-1/2 -translate-y-1/2 size-3.5 z-10 left-2.5 text-muted-foreground pointer-events-none shrink-0"
                  strokeWidth={1.5}
                />
                <Input
                  ref={searchInputRef}
                  autoFocus
                  placeholder="Search conversations..."
                  aria-label="Search conversations"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setSearchQuery('');
                      setIsSearchExpanded(false);
                    }
                  }}
                  onBlur={() => {
                    if (!searchQuery) {
                      setIsSearchExpanded(false);
                    }
                  }}
                  className="rounded-none border-0 focus-visible:ring-0 h-full text-12 font-normal py-0 leading-none border-none bg-transparent focus:outline-none outline-none shadow-none w-full placeholder:text-muted-foreground pl-8 pr-7 text-foreground"
                />
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon-xs"
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                      }}
                      onClick={handleClearSearch}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center justify-center size-5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer rounded-md outline-none"
                      aria-label="Clear search"
                    >
                      <X className="size-3 shrink-0" strokeWidth={1.5} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">Clear search</TooltipContent>
                </Tooltip>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-15 font-semibold tracking-tight text-foreground">
                  Chat
                </span>
                {totalBadgeCount > 0 && (
                  <span
                    className="px-1.5 py-0.2 rounded-full text-11 font-mono font-medium bg-muted text-foreground border border-border tabular-nums"
                    title={`${totalUnreadMessages} unread messages, ${pendingFriendRequests} pending requests`}
                  >
                    {totalBadgeCount}
                  </span>
                )}
              </div>
            )}
            {(!isSearchExpanded && !searchQuery || activeConversation) && (
              <div className="flex items-center gap-1">
                {!embedded && !activeConversation && (
                  <Tooltip delayDuration={150}>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                        onClick={expandSearch}
                        aria-label="Search conversations"
                      >
                        <Search className="size-3.5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">Search conversations</TooltipContent>
                  </Tooltip>
                )}
                {pendingFriendRequests > 0 && (
                  <Tooltip delayDuration={150}>
                    <TooltipTrigger asChild>
                      <Link
                        href="/chat"
                        onClick={() => setIsOpen(false)}
                        aria-label={`${pendingFriendRequests} pending friend request${pendingFriendRequests > 1 ? 's' : ''}`}
                        className="h-6 px-1.5 rounded-md text-11 font-medium bg-muted text-foreground hover:bg-muted/80 flex items-center gap-1 border border-border transition-colors"
                      >
                        <UserPlus className="size-3 text-foreground" />
                        <span className="font-mono text-11 font-semibold tabular-nums">{pendingFriendRequests}</span>
                      </Link>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">
                      {pendingFriendRequests} pending friend request{pendingFriendRequests > 1 ? 's' : ''}
                    </TooltipContent>
                  </Tooltip>
                )}
                <Tooltip delayDuration={150}>
                  <TooltipTrigger asChild>
                    <Link
                      href={activeConversation ? `/chat?id=${activeConversation.id}` : '/chat'}
                      onClick={() => setIsOpen(false)}
                      title="Full screen"
                      aria-label="Full screen"
                      className="size-7 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      <Maximize2 className="size-3.5" />
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">Full screen</TooltipContent>
                </Tooltip>
                {!embedded && (
                  <Tooltip delayDuration={150}>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
                        onClick={() => setIsOpen(false)}
                        title="Minimize"
                        aria-label="Minimize"
                      >
                        <X className="size-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">Minimize</TooltipContent>
                  </Tooltip>
                )}
              </div>
            )}
          </div>
          {/* Body */}
          {activeConversation ? (
            <FloatingConversationView
              conversation={activeConversation}
              currentUserId={user?.id}
            />
          ) : (
            <div className={cn('flex-1 flex flex-col min-h-0', !embedded && 'bg-background')}>
              {/* Tabs */}
              {!embedded && (
                <div className="shrink-0 border-b border-border bg-background px-2 py-1.5">
                  <div className="grid grid-cols-2 gap-0.5 rounded-md bg-muted/50 p-0.5">
                    {(['inbox', 'channels'] as const).map((tab) => (
                      <Button variant="ghost"
                        key={tab}
                        onClick={() => setFilterTab(tab)}
                        className={cn(
                          'h-7 rounded-[4px] px-2 text-12 font-medium transition-colors cursor-pointer outline-none',
                          filterTab === tab
                            ? 'bg-background text-foreground shadow-xs hover:bg-background'
                            : 'text-muted-foreground hover:bg-transparent hover:text-foreground',
                        )}
                      >
                        {tab === 'inbox' ? 'Inbox' : 'Channels'}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
              {/* List */}
              <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-0.5 sidebar-scrollbar">
                {filteredList.length === 0 ? (
                  <div className="flex h-full min-h-[220px] items-center justify-center px-6 pb-10">
                    <div className="flex max-w-[220px] flex-col items-center text-center">
                      <div className="mb-3 flex size-9 items-center justify-center rounded-md border border-border bg-muted/60 text-muted-foreground">
                        {filterTab === 'inbox' ? (
                          <MessageSquare className="size-4" strokeWidth={1.6} />
                        ) : (
                          <Hash className="size-4" strokeWidth={1.6} />
                        )}
                      </div>
                      <h3 className="text-13 font-semibold text-foreground">
                        {filterTab === 'inbox' ? 'Your inbox is empty' : 'No channels yet'}
                      </h3>
                      <p className="mt-1 text-11 leading-relaxed text-muted-foreground">
                        {filterTab === 'inbox'
                          ? 'Direct and group messages will appear here.'
                          : currentSpaceName
                            ? `Channels for ${currentSpaceName} will appear here.`
                            : 'Space channels will appear here.'}
                      </p>
                    </div>
                  </div>
                ) : (
                  filteredList.map((conv) => (
                    <Button variant="ghost"
                      key={conv.id}
                      onClick={() => setSelectedConversation(conv)}
                      className="h-auto justify-start text-[length:inherit] font-normal whitespace-normal text-inherit w-full px-2 py-2 rounded-md flex items-center gap-2.5 hover:bg-muted text-left transition-colors cursor-pointer outline-none group"
                    >
                      {conv.type === 'project_channel' ? (
                        <div className="size-8 rounded-md bg-muted border border-border flex items-center justify-center shrink-0">
                          <Hash className="size-3.5 text-muted-foreground group-hover:text-foreground" />
                        </div>
                      ) : (
                        <div className="relative shrink-0">
                          <Avatar className="size-8">
                            <AvatarImage src={conv.avatar || conv.otherUser?.avatar || undefined} />
                            <AvatarFallback className="text-11 font-medium bg-muted text-foreground">
                              {conv.name.slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="text-13 font-medium text-foreground truncate">
                            {conv.name}
                          </span>
                          {conv.unreadCount > 0 && (
                            <span className="px-1.5 py-0.2 rounded-full text-11 font-mono font-medium tabular-nums bg-muted text-foreground border border-border shrink-0">
                              {conv.unreadCount}
                            </span>
                          )}
                        </div>
                        {conv.lastMessageSnippet && (
                          <p className="text-11 text-muted-foreground truncate">
                            {conv.lastSenderName ? `${conv.lastSenderName}: ` : ''}
                            {conv.lastMessageSnippet}
                          </p>
                        )}
                      </div>
                    </Button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
