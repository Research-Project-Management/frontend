'use client';

import React, { useMemo, useEffect, useRef } from 'react';
import { useParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import { Check, ChevronDown, Hash, Plus } from 'lucide-react';
import { getChatLastChannelKey, safeGetStorage, safeSetStorage } from '@/config/storage-keys';
import { Button } from '@/shared/components/ui/button';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useProject } from '@/features/projects/shell/hooks/use-project';
import { ChatWindow } from '@/features/chat/components/ChatWindow';
import { useProjectChannels } from '@/features/chat/hooks/use-chat-queries';
import { useChatStore } from '@/features/chat/store/chat.store';
import type { ConversationItem } from '@/features/chat/types/chat.types';

const CreateChannelModal = dynamic(
  () => import('@/features/chat/components/CreateChannelModal').then((m) => m.CreateChannelModal),
  { ssr: false }
);

export function ProjectChatPage() {
  const params = useParams<{ projectId: string }>();
  const projectId = params?.projectId || '';
  const { user: currentUser } = useAuth();
  const { project, yourRole } = useProject(projectId);

  const canManageChannels = useMemo(() => {
    const normalizedRole = yourRole?.toLowerCase();
    if (normalizedRole === 'owner' || normalizedRole === 'coordinator' || normalizedRole === 'admin') {
      return true;
    }
    if (!project || !currentUser?.id) return false;
    const p = project as {
      createdById?: string;
      ownerId?: string;
      members?: Array<{ id?: string; userId?: string; role?: string; user?: { id?: string } }>;
    };
    if (p.createdById === currentUser.id || p.ownerId === currentUser.id) return true;
    const me = (p.members ?? []).find((m) => (m.user?.id || m.userId || m.id) === currentUser.id);
    const role = me?.role?.toLowerCase();
    return role === 'owner' || role === 'coordinator' || role === 'admin';
  }, [project, yourRole, currentUser?.id]);

  const {
    data: projectChannels = [],
    isLoading: isChannelsLoading,
    isError: isChannelsError,
    error: channelsError,
    refetch: refetchChannels,
  } = useProjectChannels(projectId);

  const {
    activeConversation,
    activeConversationId,
    setActiveConversation,
    openCreateChannelModal,
    isCreateChannelModalOpen,
  } = useChatStore();

  const prevProjectIdRef = useRef(projectId);
  useEffect(() => {
    if (prevProjectIdRef.current !== projectId) {
      prevProjectIdRef.current = projectId;
      if (activeConversation && activeConversation.type?.toLowerCase() !== 'direct') {
        setActiveConversation(null);
      }
    }
  }, [projectId, activeConversation, setActiveConversation]);

  const isDirect = activeConversation?.type?.toLowerCase() === 'direct';

  // Resolve active conversation: project-scoped DM/channel -> active channel in projectChannels -> last opened channel -> default #general
  const currentConversation = useMemo<ConversationItem | null>(() => {
    if (isDirect && activeConversation) {
      const convProjId = (activeConversation as { projectId?: string | null }).projectId;
      if (!convProjId || convProjId === projectId) {
        return activeConversation;
      }
    }
    if (activeConversationId) {
      const matchedChannel = projectChannels.find(
        (c) => c.id === activeConversationId && (!c.projectId || c.projectId === projectId),
      );
      if (matchedChannel) return matchedChannel;
    }
    if (typeof window !== 'undefined' && projectId) {
      const savedId = safeGetStorage(getChatLastChannelKey(projectId));
      if (savedId) {
        const savedChannel = projectChannels.find((c) => c.id === savedId);
        if (savedChannel) return savedChannel;
      }
    }
    const defaultChan = projectChannels.find((c) => c.isDefault);
    return defaultChan || projectChannels[0] || null;
  }, [isDirect, activeConversation, activeConversationId, projectChannels, projectId]);

  // Persist last opened channel per project & sync store
  useEffect(() => {
    if (currentConversation && currentConversation.type?.toLowerCase() !== 'direct' && projectId) {
      safeSetStorage(getChatLastChannelKey(projectId), currentConversation.id);
      if (activeConversationId !== currentConversation.id) {
        setActiveConversation(currentConversation);
      }
    }
  }, [currentConversation, projectId, activeConversationId, setActiveConversation]);

  const backToProjectHref = `/projects/${projectId}/work-items`;

  return (
    <div className="flex-1 flex min-h-0 flex-col h-full bg-background overflow-hidden select-none">
      {/* Main Messaging Canvas (Single clean header from ChatWindow) */}
      <div className="flex-1 min-h-0 flex flex-col relative overflow-hidden">
        {isChannelsLoading && !currentConversation ? (
          <div className="flex-1 flex flex-col p-4 space-y-4 overflow-hidden">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-start gap-3">
                <Skeleton className="size-8 rounded-full shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-3.5 w-24 rounded-sm" />
                    <Skeleton className="h-3 w-12 rounded-sm opacity-60" />
                  </div>
                  <Skeleton className="h-3.5 w-3/4 rounded-sm" />
                </div>
              </div>
            ))}
          </div>
        ) : currentConversation ? (
          <ChatWindow
            conversation={currentConversation}
            backHref={backToProjectHref}
            showSidebarToggle={false}
            canManageChannels={canManageChannels}
            mobileChannelSwitcher={
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="Switch project channel"
                    className="lg:hidden relative inline-flex items-center gap-1.5 h-7 px-2 rounded-md border border-border bg-background hover:bg-muted text-13 font-semibold text-foreground min-w-0 max-w-[220px] sm:max-w-[280px] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden"
                  >
                    {currentConversation.type?.toLowerCase() === 'project_channel' ? (
                      <Hash className="size-3.5 text-muted-foreground shrink-0" />
                    ) : (
                      <Avatar className="size-4 shrink-0">
                        <AvatarImage
                          src={currentConversation.avatar || currentConversation.otherUser?.avatar || undefined}
                        />
                        <AvatarFallback className="text-9 font-medium bg-muted text-foreground">
                          {(currentConversation.name || 'U').slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                    )}
                    <span className="truncate">
                      {currentConversation.name || currentConversation.otherUser?.name || 'general'}
                    </span>
                    <ChevronDown className="size-3.5 text-muted-foreground shrink-0" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-60 rounded-md shadow-overlay">
                  {projectChannels.map((ch) => {
                    const isActive = currentConversation.id === ch.id;
                    return (
                      <DropdownMenuItem
                        key={ch.id}
                        onClick={() => setActiveConversation(ch)}
                        className="flex items-center gap-2 text-13 cursor-pointer rounded-md"
                      >
                        <Hash className="size-3.5 text-muted-foreground shrink-0" />
                        <span className="truncate flex-1">{ch.name || 'general'}</span>
                        {ch.unreadCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full text-11 font-mono font-medium bg-muted text-foreground border border-border tabular-nums shrink-0">
                            {ch.unreadCount}
                          </span>
                        )}
                        {isActive && <Check className="size-3.5 text-primary shrink-0" />}
                      </DropdownMenuItem>
                    );
                  })}
                  {canManageChannels && (
                    <>
                      {projectChannels.length > 0 && <DropdownMenuSeparator />}
                      <DropdownMenuItem
                        onClick={() => openCreateChannelModal(projectId)}
                        className="flex items-center gap-2 text-13 font-medium text-foreground cursor-pointer rounded-md"
                      >
                        <Plus className="size-3.5 text-foreground shrink-0" />
                        <span>New channel</span>
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            }
          />
        ) : isChannelsError ? (
          <WorkspaceErrorState
            title="Unable to load discussions"
            error={channelsError}
            action={
              <Button size="sm" variant="outline" onClick={() => void refetchChannels()}>
                Retry
              </Button>
            }
          />
        ) : (
          <WorkspaceEmptyState
            variant="document"
            title="No discussions yet"
            description="Start conversations and share ideas with team members working on this project."
            action={
              canManageChannels ? (
                <Button
                  size="sm"
                  onClick={() => openCreateChannelModal(projectId)}
                  className="gap-1.5 h-8 text-12 font-medium cursor-pointer"
                >
                  <Plus className="size-3.5" />
                  Create channel
                </Button>
              ) : undefined
            }
          />
        )}
      </div>

      {isCreateChannelModalOpen && <CreateChannelModal />}
    </div>
  );
}

export default ProjectChatPage;
