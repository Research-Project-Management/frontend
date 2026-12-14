import { create } from 'zustand';
import { ConversationItem, ChatMessage, FilterTab } from '../types/chat.types';

const INITIAL_CHAT_TRANSIENT_STATE = {
  activeConversationId: null as string | null,
  activeConversation: null as ConversationItem | null,
  filterTab: 'all' as FilterTab,
  searchQuery: '',
  replyingToMessage: null as ChatMessage | null,
  typingUsers: {} as Record<string, string[]>,
  isCreateChannelModalOpen: false,
  selectedProjectIdForChannel: null as string | null,
  isCreateGroupModalOpen: false,
  isFriendManagerModalOpen: false,
};

interface ChatStore {
  // Sidebar state
  isSidebarOpen: boolean;
  sidebarWidth: number;
  setSidebarWidth: (width: number) => void;
  isFloatingChatOpen: boolean;
  toggleFloatingChat: () => void;
  setFloatingChatOpen: (open: boolean) => void;

  // Navigation & Selection
  activeConversationId: string | null;
  activeConversation: ConversationItem | null;
  filterTab: FilterTab;
  searchQuery: string;

  // Replying state
  replyingToMessage: ChatMessage | null;

  // Realtime typing indicators
  typingUsers: Record<string, string[]>;

  // Modals state
  isCreateChannelModalOpen: boolean;
  selectedProjectIdForChannel: string | null;
  isCreateGroupModalOpen: boolean;
  isFriendManagerModalOpen: boolean;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;

  // Actions
  setActiveConversation: (conv: ConversationItem | null) => void;
  setActiveConversationId: (id: string | null) => void;
  setFilterTab: (tab: FilterTab) => void;
  setSearchQuery: (query: string) => void;
  setReplyingToMessage: (msg: ChatMessage | null) => void;

  setTypingUser: (conversationId: string, userName: string, isTyping: boolean) => void;

  openCreateChannelModal: (projectId: string) => void;
  closeCreateChannelModal: () => void;
  openCreateGroupModal: () => void;
  closeCreateGroupModal: () => void;
  openFriendManagerModal: () => void;
  closeFriendManagerModal: () => void;
  resetChatState: () => void;
}

export const useChatStore = create<ChatStore>((set) => ({
  isSidebarOpen: true,
  sidebarWidth: 240,
  setSidebarWidth: (width) => set({ sidebarWidth: Math.min(Math.max(width, 200), 400) }),
  isFloatingChatOpen: false,
  toggleFloatingChat: () => set((s) => ({ isFloatingChatOpen: !s.isFloatingChatOpen })),
  setFloatingChatOpen: (open) => set({ isFloatingChatOpen: open }),
  ...INITIAL_CHAT_TRANSIENT_STATE,
  toggleSidebar: () => set((s) => ({ isSidebarOpen: !s.isSidebarOpen })),
  setSidebarOpen: (open) => set({ isSidebarOpen: open }),

  setActiveConversation: (conv) =>
    set({
      activeConversation: conv,
      activeConversationId: conv?.id || null,
      replyingToMessage: null,
    }),

  setActiveConversationId: (id) =>
    set({
      activeConversationId: id,
      replyingToMessage: null,
    }),

  setFilterTab: (tab) => set({ filterTab: tab }),
  setSearchQuery: (query) => set({ searchQuery: query }),
  setReplyingToMessage: (msg) => set({ replyingToMessage: msg }),

  setTypingUser: (conversationId, userName, isTyping) =>
    set((state) => {
      const current = state.typingUsers[conversationId] || [];
      const updated = isTyping
        ? Array.from(new Set([...current, userName]))
        : current.filter((u) => u !== userName);
      return {
        typingUsers: {
          ...state.typingUsers,
          [conversationId]: updated,
        },
      };
    }),

  openCreateChannelModal: (projectId) =>
    set({
      isCreateChannelModalOpen: true,
      selectedProjectIdForChannel: projectId,
    }),

  closeCreateChannelModal: () =>
    set({
      isCreateChannelModalOpen: false,
      selectedProjectIdForChannel: null,
    }),

  openCreateGroupModal: () => set({ isCreateGroupModalOpen: true }),
  closeCreateGroupModal: () => set({ isCreateGroupModalOpen: false }),

  openFriendManagerModal: () => set({ isFriendManagerModalOpen: true }),
  closeFriendManagerModal: () => set({ isFriendManagerModalOpen: false }),
  resetChatState: () => set({ ...INITIAL_CHAT_TRANSIENT_STATE }),
}));

export function resetChatState(): void {
  useChatStore.getState().resetChatState();
}
