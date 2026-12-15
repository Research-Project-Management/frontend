'use client';

import React, { useRef, useEffect, useMemo, useCallback, useState } from 'react';
import {
  ArrowLeft,
  Hash,
  Info,
  MoreVertical,
  Loader2,
  PanelLeft,
  MessageSquare,
  Link2,
  Trash2,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useChatStore } from '../store/chat.store';
import {
  useInfiniteMessages,
  useSendMessage,
  useAddReaction,
  CHAT_QUERY_KEYS,
} from '../hooks/use-chat-queries';
import { useChatSocket } from '../realtime/useChatRealtime';
import { MessageItem } from './MessageItem';
import { ChatInput } from './ChatInput';
import { ConversationCallActions } from '@/features/call';
import { ChatMessage, ConversationItem, ChatAttachment } from '../types/chat.types';
import { resolveChatSenderName } from '../domain/chat.domain';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';

interface ChatWindowProps {
  conversation: ConversationItem | null;
  backHref?: string;
  showSidebarToggle?: boolean;
  canManageChannels?: boolean;
  onMobileBack?: () => void;
  mobileChannelSwitcher?: React.ReactNode;
}

export function ChatWindow({
  conversation,
  showSidebarToggle = true,
  canManageChannels = false,
  onMobileBack,
  mobileChannelSwitcher,
}: ChatWindowProps) {
  const { user } = useAuth();
  const {
    typingUsers,
    setReplyingToMessage,
    isSidebarOpen,
    toggleSidebar,
  } = useChatStore();

  const conversationId = conversation?.id || null;

  // React Query Infinite Messages
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading: isLoadingMessages,
    isError: isErrorMessages,
    error: messagesError,
  } = useInfiniteMessages(conversationId);

  // Realtime Socket
  const { emitTyping, sendSocketMessage, emitReaction } =
    useChatSocket(conversationId);

  // Mutations
  const sendMessageMutation = useSendMessage(
    conversationId,
    sendSocketMessage,
  );
  const addReactionMutation = useAddReaction(emitReaction);

  const scrollViewportRef = useRef<HTMLDivElement>(null);
  const isInitialScrollRef = useRef(true);
  const prevMessagesLengthRef = useRef(0);
  const isNearBottomRef = useRef(true);

  // Flatten messages: pages are returned descending (newest first).
  // For standard chat UI (bottom is newest), we reverse the full list.
  const flatMessages = useMemo(() => {
    if (!data?.pages) return [];
    const allDescending = data.pages.flatMap((page) => page.messages);
    return [...allDescending].reverse();
  }, [data]);

  // Auto-scroll logic:
  // 1. Initial conversation load: instant jump to bottom
  // 2. When new messages arrive:
  //    - If current user sent it: smooth scroll down immediately
  //    - If received from room: smooth scroll down if already near bottom (<= 150px)
  useEffect(() => {
    const el = scrollViewportRef.current;
    if (!el || flatMessages.length === 0) return;

    if (isInitialScrollRef.current) {
      el.scrollTop = el.scrollHeight;
      isInitialScrollRef.current = false;
      prevMessagesLengthRef.current = flatMessages.length;
      return;
    }

    const hasNewMessage = flatMessages.length > prevMessagesLengthRef.current;
    prevMessagesLengthRef.current = flatMessages.length;

    if (hasNewMessage) {
      const lastMessage = flatMessages[flatMessages.length - 1];
      const isSentByMe = lastMessage?.senderId === user?.id;

      if (isSentByMe || isNearBottomRef.current) {
        requestAnimationFrame(() => {
          if (scrollViewportRef.current) {
            scrollViewportRef.current.scrollTo({
              top: scrollViewportRef.current.scrollHeight,
              behavior: 'smooth',
            });
          }
        });
      }
    }
  }, [flatMessages, user?.id]);

  // Reset initial scroll flag when changing conversation
  useEffect(() => {
    isInitialScrollRef.current = true;
    prevMessagesLengthRef.current = 0;
    isNearBottomRef.current = true;
  }, [conversationId]);

  // Scroll handler for Reverse Infinite Scroll and near-bottom tracking
  const handleScroll = useCallback(() => {
    const el = scrollViewportRef.current;
    if (!el) return;

    // Track if user is near bottom
    const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isNearBottomRef.current = distanceToBottom < 150;

    // Reverse Infinite Scroll (load older messages when scrolled near top)
    if (!hasNextPage || isFetchingNextPage) return;

    if (el.scrollTop < 100) {
      const prevScrollHeight = el.scrollHeight;
      const prevScrollTop = el.scrollTop;

      fetchNextPage().then(() => {
        // Retain scroll position to prevent jarring jump
        requestAnimationFrame(() => {
          if (el) {
            const heightDiff = el.scrollHeight - prevScrollHeight;
            el.scrollTop = prevScrollTop + heightDiff;
          }
        });
      });
    }
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  const handleSendMessage = (
    content: string,
    replyTo?: ChatMessage | null,
    attachments?: ChatAttachment[],
  ) => {
    const isImage = attachments?.length
      ? attachments.every(
          (a) =>
            a.type === 'image' ||
            a.mimeType?.startsWith('image/') ||
            /\.(png|jpe?g|gif|webp|svg)$/i.test(a.url || a.name),
        )
      : false;

    // 1. Single channel mutation: creates instant 0ms optimistic message with reply quote in UI & persists to DB
    sendMessageMutation.mutate({
      content,
      attachments,
      type: attachments?.length ? (isImage ? 'image' : 'file') : 'text',
      replyToId: replyTo?.id,
      replyTo: replyTo
        ? {
            id: replyTo.id,
            content: replyTo.content,
            sender: {
              id: replyTo.sender?.id,
              name: resolveChatSenderName(replyTo.sender),
            },
          }
        : null,
    });

    // 2. Scroll to bottom immediately on send
    requestAnimationFrame(() => {
      if (scrollViewportRef.current) {
        scrollViewportRef.current.scrollTo({
          top: scrollViewportRef.current.scrollHeight,
          behavior: 'smooth',
        });
      }
    });
  };

  const handleReaction = (messageId: string, emoji: string) => {
    addReactionMutation.mutate({ messageId, emoji });
  };

  const activeTypers = conversationId ? typingUsers[conversationId] || [] : [];

  if (!conversation) {
    return (
      <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden select-none">
        {/* Topbar: Standard height h-11 with border-b matching LibraryTopbar & ProjectTopbar */}
        <header
          className="h-11 shrink-0 border-b border-border px-3 sm:px-4 flex items-center justify-between bg-transparent select-none"
          style={{ paddingLeft: 'max(0.75rem, var(--header-offset, 0px))' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            {onMobileBack && (
              <button
                type="button"
                onClick={onMobileBack}
                aria-label="Back to conversations"
                className="relative inline-flex items-center gap-1 h-7 px-2 rounded-md text-12 font-medium text-foreground hover:bg-muted cursor-pointer transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden"
              >
                <ArrowLeft className="size-3.5 shrink-0" />
                <span>Back</span>
              </button>
            )}
            {showSidebarToggle && !isSidebarOpen && (
              <div className="flex items-center gap-1.5 -ml-1 mr-0.5 shrink-0">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={toggleSidebar}
                      className="size-8 rounded-md text-foreground hover:bg-muted cursor-pointer transition-colors select-none shrink-0"
                      aria-label="Expand sidebar"
                    >
                      <PanelLeft className="size-4 text-foreground shrink-0" strokeWidth={1.5} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" align="start" sideOffset={6}>
                    Expand sidebar
                  </TooltipContent>
                </Tooltip>
                <div className="h-4 w-px bg-border shrink-0" aria-hidden="true" />
              </div>
            )}

            <nav aria-label="Breadcrumbs" className="flex items-center gap-1.5 text-13 font-medium">
              <span className="text-foreground flex items-center gap-1.5 font-heading font-semibold">
                <MessageSquare className="size-4 shrink-0 text-foreground" />
                <span>Messages</span>
              </span>
            </nav>
          </div>
        </header>

        {/* Empty State */}
        <div className="flex-1 flex items-center justify-center p-8 bg-background">
          <WorkspaceEmptyState
            variant="chat"
            title="Select a conversation to start"
            description="Choose a project channel, direct message, or group from the left panel to begin collaborating."
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden">
      {/* Topbar: Standard height h-11 with border-b matching LibraryTopbar & ProjectTopbar */}
      <header
        className="h-11 shrink-0 border-b border-border px-3 sm:px-4 flex items-center justify-between bg-transparent select-none"
        style={{ paddingLeft: 'max(0.75rem, var(--header-offset, 0px))' }}
      >
        <div className="flex items-center gap-2 truncate min-w-0 mr-2">
          {onMobileBack && (
            <button
              type="button"
              onClick={onMobileBack}
              aria-label="Back to conversations"
              className="relative inline-flex items-center gap-1 h-7 px-2 rounded-md text-12 font-medium text-foreground hover:bg-muted cursor-pointer transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden"
            >
              <ArrowLeft className="size-3.5 shrink-0" />
              <span>Back</span>
            </button>
          )}

          {/* Sidebar Toggle when collapsed */}
          {showSidebarToggle && !isSidebarOpen && (
            <div className="flex items-center gap-1.5 -ml-1 mr-0.5 shrink-0">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={toggleSidebar}
                    className="size-8 rounded-md text-foreground hover:bg-muted cursor-pointer transition-colors select-none shrink-0"
                    aria-label="Expand sidebar"
                  >
                    <PanelLeft className="size-4 text-foreground shrink-0" strokeWidth={1.5} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" align="start" sideOffset={6}>
                  Expand sidebar
                </TooltipContent>
              </Tooltip>
              <div className="h-4 w-px bg-border shrink-0" aria-hidden="true" />
            </div>
          )}

          {/* Mobile/Tablet Channel Switcher (< 1024px) when provided */}
          {mobileChannelSwitcher}

          {/* Breadcrumbs Navigation matching Flux style */}
          <nav
            aria-label="Breadcrumbs"
            className={mobileChannelSwitcher ? 'hidden lg:flex items-center gap-1.5 text-13 font-medium min-w-0 truncate' : 'flex items-center gap-1.5 text-13 font-medium min-w-0 truncate'}
          >
            <div className="flex items-center gap-1.5 font-heading font-semibold text-13 text-foreground truncate min-w-0">
              {conversation.type === 'project_channel' ? (
                <>
                  <Hash className="size-3.5 text-muted-foreground shrink-0" />
                  <span className="truncate">{conversation.name}</span>
                </>
              ) : conversation.type === 'group' ? (
                <>
                  <Avatar className="size-5 rounded-md shrink-0">
                    <AvatarImage src={conversation.avatar || undefined} />
                    <AvatarFallback className="rounded-md text-10 font-medium bg-muted text-foreground">
                      {(conversation.name || 'G').slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className="truncate">{conversation.name || 'Group'}</span>
                </>
              ) : (
                <>
                  <div className="relative shrink-0">
                    <Avatar className="size-5 rounded-full">
                      <AvatarImage src={conversation.avatar || conversation.otherUser?.avatar || undefined} />
                      <AvatarFallback className="text-10 font-medium bg-muted text-foreground">
                        {(conversation.name || conversation.otherUser?.name || 'U').slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span className="absolute bottom-0 right-0 size-1.5 rounded-full bg-success ring-1 ring-background" />
                  </div>
                  <span className="truncate">{conversation.name || conversation.otherUser?.name || 'Direct message'}</span>
                </>
              )}
            </div>
          </nav>
        </div>

        <ConversationCallActions conversation={conversation} />
      </header>

      {/* Messages Scroll Area */}
      <div
        ref={scrollViewportRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-4 py-4 space-y-1"
      >
        {/* Loading Spinner for older messages */}
        {isFetchingNextPage && (
          <div className="py-2 flex items-center justify-center">
            <Loader2 className="size-4 animate-spin text-muted-foreground" />
          </div>
        )}

        {/* Initial Loading */}
        {isLoadingMessages ? (
          <div className="h-full flex items-center justify-center">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          </div>
        ) : isErrorMessages ? (
          <div className="h-full flex items-center justify-center p-6">
            <WorkspaceErrorState
              title="Unable to load messages"
              description="An error occurred while loading message history for this conversation."
              error={messagesError}
            />
          </div>
        ) : flatMessages.length === 0 ? (
          <div className="h-full flex items-center justify-center p-6 select-none">
            <WorkspaceEmptyState
              variant="chat"
              isCompact
              title={`Welcome to ${conversation.type === 'project_channel' ? `#${conversation.name}` : conversation.name}!`}
              description={`This is the start of the ${conversation.type === 'project_channel' ? `#${conversation.name} channel` : conversation.name}. Send a message to start collaborating with members!`}
            />
          </div>
        ) : (
          flatMessages.map((msg: ChatMessage) => (
            <MessageItem
              key={msg.id}
              message={msg}
              isSelf={msg.senderId === user?.id}
              onReply={setReplyingToMessage}
              onReaction={handleReaction}
            />
          ))
        )}
      </div>

      {/* Realtime Typing Indicator */}
      {activeTypers.length > 0 && (
        <div className="px-4 py-1 text-11 text-muted-foreground italic flex items-center gap-1.5 animate-pulse bg-background">
          <span className="size-1.5 rounded-full bg-muted-foreground" />
          <span>
            {activeTypers.join(', ')} {activeTypers.length === 1 ? 'is typing...' : 'are typing...'}
          </span>
        </div>
      )}

      {/* Input */}
      <ChatInput
        key={conversationId ?? 'none'}
        conversationId={conversationId}
        projectId={conversation?.projectId}
        onSendMessage={handleSendMessage}
        onTyping={emitTyping}
        isSending={sendMessageMutation.isPending}
      />
    </div>
  );
}
