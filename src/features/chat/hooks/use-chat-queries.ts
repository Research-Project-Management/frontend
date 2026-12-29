import { useMemo } from 'react';
import {
  type InfiniteData,
  useQuery,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { chatService } from '../services/chat.service';
import {
  ChatAttachment,
  ChatMessage,
  MessageType,
  SendChatMessageInput,
} from '../types/chat.types';
import {
  resolveChatSenderAvatar,
  resolveChatSenderName,
} from '../domain/chat.domain';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { toast } from 'sonner';

interface MessagesPageData {
  messages: ChatMessage[];
  nextCursor: string | null;
}

interface SendMessageOptimisticContext {
  previousMessages?: InfiniteData<MessagesPageData>;
  tempId: string;
}

export const CHAT_QUERY_KEYS = {
  conversations: (spaceId?: string | null) => ['chat-conversations', spaceId ?? null] as const,
  projectChannels: (spaceId: string | null) => ['chat-project-channels', spaceId] as const,
  messages: (convId: string | null) => ['chat-messages', convId] as const,
  friends: ['chat-friends'] as const,
  friendRequests: ['chat-friend-requests'] as const,
};

export function useConversations(spaceId?: string | null) {
  return useQuery({
    queryKey: CHAT_QUERY_KEYS.conversations(spaceId),
    queryFn: () => chatService.getConversations(spaceId),
    staleTime: 1000 * 60 * 2, // 2 minutes (real-time updates arrive via WebSocket)
    refetchOnWindowFocus: false,
  });
}

export function useSpaceChannels(spaceId: string | null) {
  return useQuery({
    queryKey: CHAT_QUERY_KEYS.projectChannels(spaceId),
    queryFn: async () => {
      if (!spaceId) return [];
      return chatService.getProjectChannels(spaceId);
    },
    enabled: Boolean(spaceId),
    staleTime: 1000 * 60,
  });
}

export function useInfiniteMessages(conversationId: string | null) {
  return useInfiniteQuery({
    queryKey: CHAT_QUERY_KEYS.messages(conversationId),
    queryFn: async ({ pageParam }) => {
      if (!conversationId) return { messages: [], nextCursor: null };
      return chatService.getMessages(conversationId, pageParam as string | undefined, 25);
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage?.nextCursor ?? undefined,
    enabled: !!conversationId,
    staleTime: 1000 * 60, // 1 minute
  });
}

export function useFriends() {
  return useQuery({
    queryKey: CHAT_QUERY_KEYS.friends,
    queryFn: () => chatService.getFriends(),
    staleTime: 1000 * 60 * 2,
    refetchOnWindowFocus: false,
  });
}

export function useFriendRequests() {
  return useQuery({
    queryKey: CHAT_QUERY_KEYS.friendRequests,
    queryFn: () => chatService.getFriendRequests(),
    staleTime: 1000 * 60 * 2,
    refetchOnWindowFocus: false,
  });
}

export function useChatBadgeCounts(spaceId?: string | null) {
  const { data: conversations } = useConversations(spaceId);
  const { data: friendRequests } = useFriendRequests();

  const totalUnreadMessages = useMemo(() => {
    if (!conversations) return 0;
    const all = [
      ...(conversations.directs || []),
      ...(conversations.groups || []),
      ...(conversations.projectChannels || []),
    ];
    return all.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
  }, [conversations]);

  const pendingFriendRequests = friendRequests?.incoming?.length || 0;
  const totalBadgeCount = totalUnreadMessages + pendingFriendRequests;

  return {
    totalUnreadMessages,
    pendingFriendRequests,
    totalBadgeCount,
  };
}

export function useSendMessage(
  conversationId: string | null,
  sendMessageOverSocket: (dto: SendChatMessageInput) => Promise<ChatMessage>,
) {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (dto: {
      content: string;
      type?: MessageType;
      attachments?: ChatAttachment[];
      replyToId?: string;
      replyTo?: {
        id: string;
        content: string;
        sender?: { id?: string; name?: string | null } | null;
      } | null;
    }) => {
      if (!conversationId) throw new Error('No active conversation');
      return sendMessageOverSocket({
        content: dto.content,
        type: dto.type,
        attachments: dto.attachments,
        replyToId: dto.replyToId,
      });
    },
    onMutate: async (newDto) => {
      if (!conversationId) return;

      // 1. Cancel any outgoing refetches so they don't overwrite optimistic update
      await queryClient.cancelQueries({ queryKey: CHAT_QUERY_KEYS.messages(conversationId) });

      // 2. Snapshot previous cache
      const previousMessages = queryClient.getQueryData<InfiniteData<MessagesPageData>>(
        CHAT_QUERY_KEYS.messages(conversationId),
      );

      // 3. Create instant optimistic message (0ms latency on user's screen)
      const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const optimisticMessage: ChatMessage = {
        id: tempId,
        conversationId,
        senderId: user?.id || '',
        content: newDto.content,
        type: newDto.type || 'text',
        attachments: newDto.attachments || [],
        replyToId: newDto.replyToId || null,
        replyTo: newDto.replyTo || null,
        isEdited: false,
        isDeleted: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        sender: {
          id: user?.id || '',
          email: user?.email || '',
          name: resolveChatSenderName(user, 'You'),
          avatar: resolveChatSenderAvatar(user),
        },
        reactions: [],
      };

      // 4. Inject optimistic message into query cache
      queryClient.setQueryData<InfiniteData<MessagesPageData>>(
        CHAT_QUERY_KEYS.messages(conversationId),
        (oldData) => {
          if (!oldData || !oldData.pages || oldData.pages.length === 0) {
            return {
              pageParams: [undefined],
              pages: [{ messages: [optimisticMessage], nextCursor: null }],
            };
          }
          const firstPage = oldData.pages[0];
          return {
            ...oldData,
            pages: [
              {
                ...firstPage,
                messages: [optimisticMessage, ...firstPage.messages],
              },
              ...oldData.pages.slice(1),
            ],
          };
        },
      );

      const ctx: SendMessageOptimisticContext = { previousMessages, tempId };
      return ctx;
    },
    onError: (err, _newDto, context) => {
      // Rollback on network failure
      if (conversationId && context?.previousMessages) {
        queryClient.setQueryData(
          CHAT_QUERY_KEYS.messages(conversationId),
          context.previousMessages,
        );
      }
      toast.error(
        err instanceof Error ? err.message : 'Unable to send chat message.',
      );
    },
    onSuccess: (savedMsg, _newDto, context) => {
      // Reconcile: Replace optimistic temp message with actual database message
      queryClient.setQueryData<InfiniteData<MessagesPageData>>(
        CHAT_QUERY_KEYS.messages(conversationId),
        (oldData) => {
          if (!oldData || !oldData.pages) return oldData;
          return {
            ...oldData,
            pages: oldData.pages.map((page) => ({
              ...page,
              messages: page.messages.map((m: ChatMessage) => {
                if (m.id === context?.tempId || m.id === savedMsg.id) {
                  return savedMsg;
                }
                return m;
              }),
            })),
          };
        },
      );
      queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
      queryClient.invalidateQueries({ queryKey: ['chat-project-channels'] });
    },
  });
}

export function useAddReaction(
  sendReactionOverSocket: (
    messageId: string,
    emoji: string,
    action?: 'add' | 'remove',
  ) => Promise<void>,
) {
  return useMutation({
    mutationFn: ({ messageId, emoji }: { messageId: string; emoji: string }) =>
      sendReactionOverSocket(messageId, emoji, 'add'),
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : 'Unable to add reaction.',
      );
    },
  });
}

export function useRemoveReaction() {
  return useMutation({
    mutationFn: ({ messageId, emoji }: { messageId: string; emoji: string }) =>
      chatService.removeReaction(messageId, emoji),
  });
}

export function useCreateChannel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      spaceId,
      name,
      topic,
    }: {
      spaceId: string;
      name: string;
      topic?: string;
    }) => chatService.createProjectChannel(spaceId, { name, topic }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
    },
  });
}

export function useCreateGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dto: { name: string; avatar?: string; memberIds?: string[] }) =>
      chatService.createGroupConversation(dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
    },
  });
}

export function useCreateDirect() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (targetUserId: string) =>
      chatService.createDirectConversation(targetUserId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
    },
  });
}
