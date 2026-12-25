'use client';
import React, { useState, useMemo, useRef, useEffect, KeyboardEvent } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  X,
  Maximize2,
  ArrowLeft,
  Search,
  Send,
  Hash,
  Loader2,
  Plus,
  UserPlus,
} from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useConversations, useInfiniteMessages, useSendMessage, useChatBadgeCounts } from '../hooks/use-chat-queries';
import { useChatSocket } from '../realtime/useChatRealtime';
import { ConversationItem, FilterTab } from '../types/chat.types';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { ErrorState } from '@/shared/components/ui/ErrorState';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { useChatStore } from '../store/chat.store';
import { useAiCompanionStore } from '@/features/ai/engine/shell';
import { useIsMobile } from '@/shared/hooks/use-media-query';
function isDedicatedAiOrEditorRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  if (pathname === '/ai' || pathname.startsWith('/ai/') || pathname === '/chat') return true;
  if (/^\/pages\/[^/]+(\/|$)/.test(pathname)) return true;
  return /^\/projects\/[^/]+\/(?:pages\/[^/]+|drafts\/[^/]+|editor|preview)(\/|$)/.test(pathname);
}
export default function FloatingChatWidget({
  side = 'right',
  embedded = false,
  projectId,
}: { side?: 'left' | 'right'; embedded?: boolean; projectId?: string | null } = {}) {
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
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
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
  const { data: conversationsData } = useConversations();
  const { totalUnreadMessages, pendingFriendRequests, totalBadgeCount } = useChatBadgeCounts();
  // Group conversations
  const allConversations = useMemo(() => {
    const directs = conversationsData?.directs || [];
    const groups = conversationsData?.groups || [];
    const projectChannels = conversationsData?.projectChannels || [];
    return { directs, groups, projectChannels };
  }, [conversationsData]);
  const isProjectScoped = Boolean(embedded && projectId);
  // Filtered list
  const filteredList = useMemo(() => {
    let items: ConversationItem[] = [];
    if (isProjectScoped) {
      items = allConversations.projectChannels.filter((c) => c.projectId === projectId);
    } else if (filterTab === 'all') {
      items = [
        ...allConversations.projectChannels,
        ...allConversations.directs,
        ...allConversations.groups,
      ];
    } else if (filterTab === 'project') {
      items = allConversations.projectChannels;
    } else if (filterTab === 'direct') {
      items = allConversations.directs;
    } else if (filterTab === 'group') {
      items = allConversations.groups;
    }
    const q = searchQuery.toLowerCase().trim();
    if (!q) return items;
    return items.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.lastMessageSnippet && c.lastMessageSnippet.toLowerCase().includes(q)) ||
        (c.projectName && c.projectName.toLowerCase().includes(q)),
    );
  }, [allConversations, filterTab, searchQuery, isProjectScoped, projectId]);
  const activeConversation =
    selectedConversation ?? (isProjectScoped ? (filteredList[0] ?? null) : null);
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
            selectedConversation || isProjectScoped ? 'border-b border-border' : ''
          )}>
            {selectedConversation ? (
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
                  {selectedConversation.type === 'project_channel' ? (
                    <Hash className="size-3.5 text-foreground shrink-0" />
                  ) : (
                    <Avatar className="size-6 shrink-0">
                      <AvatarImage src={selectedConversation.avatar || selectedConversation.otherUser?.avatar || undefined} />
                      <AvatarFallback className="text-11 font-medium bg-muted text-foreground">
                        {selectedConversation.name.slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  )}
                  <span className="text-13 font-semibold text-foreground truncate max-w-[160px]">
                    {selectedConversation.name}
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
                <span className="text-13 font-semibold text-foreground">
                  {embedded ? 'Chat' : 'Messages'}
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
            {(!isSearchExpanded && !searchQuery || selectedConversation) && (
              <div className="flex items-center gap-1">
                {!embedded && !selectedConversation && (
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
                      href={selectedConversation ? `/chat?id=${selectedConversation.id}` : '/chat'}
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
                <div className="px-2 shrink-0 grid grid-cols-4 border-b border-border bg-background">
                  {(['all', 'project', 'direct', 'group'] as const).map((tab) => (
                    <Button variant="ghost"
                      key={tab}
                      onClick={() => setFilterTab(tab)}
                      className={cn(
                        'h-auto px-0 gap-0 rounded-none hover:bg-transparent py-1.5 text-center text-11 transition-colors cursor-pointer capitalize outline-none truncate',
                        filterTab === tab
                          ? 'text-primary font-medium border-b-2 border-primary -mb-[1px]'
                          : 'text-muted-foreground hover:text-foreground font-normal border-b-2 border-transparent -mb-[1px]',
                      )}
                    >
                      {tab === 'project' ? 'Projects' : tab === 'direct' ? 'Direct' : tab === 'group' ? 'Groups' : 'All'}
                    </Button>
                  ))}
                </div>
              )}
              {/* List */}
              <div className="flex-1 min-h-0 overflow-y-auto p-1.5 space-y-0.5 sidebar-scrollbar">
                {filteredList.length === 0 ? (
                  <div className="h-full flex items-center justify-center p-4">
                    <EmptyState
                      variant="chat"
                      isCompact
                      title="No conversations"
                      description="No conversations found."
                    />
                  </div>
                ) : (
                  filteredList.map((conv) => (
                    <Button variant="ghost"
                      key={conv.id}
                      onClick={() => setSelectedConversation(conv)}
                      className="h-auto justify-start text-[length:inherit] font-normal whitespace-normal text-inherit w-full px-2 py-1.5 rounded-md flex items-center gap-2 hover:bg-muted text-left transition-colors cursor-pointer outline-none group"
                    >
                      {conv.type === 'project_channel' ? (
                        <div className="size-7 rounded-md bg-muted border border-border flex items-center justify-center shrink-0">
                          <Hash className="size-3.5 text-muted-foreground group-hover:text-foreground" />
                        </div>
                      ) : (
                        <div className="relative shrink-0">
                          <Avatar className="size-7">
                            <AvatarImage src={conv.avatar || conv.otherUser?.avatar || undefined} />
                            <AvatarFallback className="text-11 font-medium bg-muted text-foreground">
                              {conv.name.slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="text-12 font-medium text-foreground truncate">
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
// ── Subcomponent: Compact Conversation View inside Floating Widget ──
function FloatingConversationView({
  conversation,
  currentUserId,
}: {
  conversation: ConversationItem;
  currentUserId?: string;
}) {
  const [content, setContent] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const { data, isLoading, isError, error } = useInfiniteMessages(conversation.id);
  const { emitTyping, sendSocketMessage } = useChatSocket(conversation.id);
  const sendMessageMutation = useSendMessage(
    conversation.id,
    sendSocketMessage,
  );
  const typingDebounceRef = useRef<NodeJS.Timeout | null>(null);
  // Flatten messages
  const flatMessages = useMemo(() => {
    if (!data?.pages) return [];
    const all = data.pages.flatMap((p) => p.messages);
    return [...all].reverse();
  }, [data]);
  // Auto scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [flatMessages.length]);
  // Cleanup typing timer on unmount
  useEffect(() => {
    return () => {
      if (typingDebounceRef.current) clearTimeout(typingDebounceRef.current);
    };
  }, []);
  const handleSend = () => {
    const trimmed = content.trim();
    if (!trimmed || sendMessageMutation.isPending) return;
    if (typingDebounceRef.current) clearTimeout(typingDebounceRef.current);
    emitTyping(false);
    sendMessageMutation.mutate(
      { content: trimmed },
      { onError: () => setContent((current) => current || trimmed) },
    );
    setContent('');
    requestAnimationFrame(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    });
  };
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setContent(val);
    if (val.trim().length > 0) {
      emitTyping(true);
      if (typingDebounceRef.current) clearTimeout(typingDebounceRef.current);
      typingDebounceRef.current = setTimeout(() => {
        emitTyping(false);
      }, 1500);
    } else {
      if (typingDebounceRef.current) clearTimeout(typingDebounceRef.current);
      emitTyping(false);
    }
  };
  const handleBlur = () => {
    if (typingDebounceRef.current) clearTimeout(typingDebounceRef.current);
    emitTyping(false);
  };
  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSend();
    }
  };
  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Messages */}
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2 sidebar-scrollbar"
      >
        {isLoading ? (
          <div className="h-full flex items-center justify-center py-10">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : isError ? (
          <div className="h-full flex items-center justify-center p-4">
            <ErrorState
              title="Unable to load messages"
              description="Could not load message history."
              error={error}
            />
          </div>
        ) : flatMessages.length === 0 ? (
          <div className="h-full flex items-center justify-center p-4">
            <EmptyState
              variant="chat"
              isCompact
              title="No messages yet"
              description="Send a message to start the conversation."
            />
          </div>
        ) : (
          flatMessages.map((msg) => {
            const isSelf = msg.senderId === currentUserId;
            return (
              <div
                key={msg.id}
                className={cn('flex flex-col max-w-[85%] space-y-0.5', isSelf ? 'ml-auto items-end' : 'mr-auto items-start')}
              >
                {!isSelf && (
                  <span className="text-11 text-muted-foreground px-1 truncate">
                    {msg.sender?.name || 'User'}
                  </span>
                )}
                <div
                  className={cn(
                    'px-2.5 py-1.5 rounded-md text-12 leading-relaxed whitespace-pre-wrap break-words',
                    isSelf
                      ? 'bg-background border border-border text-foreground'
                      : 'bg-muted border border-border/50 text-foreground',
                  )}
                >
                  {msg.content}
                </div>
              </div>
            );
          })
        )}
      </div>
      {/* Input */}
      <div className="px-2.5 pb-2.5 pt-1 flex items-center gap-1.5 shrink-0">
        <Tooltip delayDuration={150}>
          <TooltipTrigger asChild>
            <Link
              href={`/chat?id=${conversation.id}`}
              aria-label="More options in full chat"
              className="size-8 rounded-md text-foreground hover:bg-muted flex items-center justify-center shrink-0 transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <Plus className="size-4 shrink-0" strokeWidth={1.75} />
            </Link>
          </TooltipTrigger>
          <TooltipContent side="top">Attach or open full chat</TooltipContent>
        </Tooltip>
        <Input
          type="text"
          aria-label="Type a message"
          value={content}
          onChange={handleChange}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          placeholder="Type a message..."
          className="flex-1 h-8 px-2.5 text-12 font-normal rounded-md bg-background border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring transition-colors"
          autoFocus
        />
        <Tooltip delayDuration={150}>
          <TooltipTrigger asChild>
            <Button
              size="icon"
              disabled={!content.trim() || sendMessageMutation.isPending}
              onClick={handleSend}
              className="size-8 rounded-md bg-primary text-primary-foreground hover:bg-primary-hover shrink-0 shadow-none transition-transform active:scale-95 disabled:opacity-50"
              aria-label="Send message"
            >
              <Send className="size-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top">Send (Enter)</TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}
