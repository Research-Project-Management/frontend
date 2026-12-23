'use client';

import React, { useMemo, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { Hash, Info, Link2, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { Button } from '@/shared/components/ui/button';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import {
  Dialog,
  DialogContent,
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
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import { Textarea } from '@/shared/components/ui/textarea';
import { cn } from '@/shared/lib/utils';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useProject } from '@/features/projects/shell/hooks/use-project';
import {
  hasProjectPermission,
  PROJECT_PERMISSION,
} from '@/features/projects/shell/utils/project-permission.util';
import {
  CHAT_QUERY_KEYS,
  useProjectChannels,
  useCreateDirect,
} from '@/features/chat/hooks/use-chat-queries';
import { chatService } from '@/features/chat/services/chat.service';
import { useChatStore } from '@/features/chat/store/chat.store';
import type { ConversationItem } from '@/features/chat/types/chat.types';

interface ProjectChatSubNavProps {
  projectId: string;
}

export function ProjectChatSubNav({ projectId }: ProjectChatSubNavProps) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const { project } = useProject(projectId);
  const { data: projectChannels = [] } = useProjectChannels(projectId);
  const createDirectMut = useCreateDirect();
  const [deletingChannel, setDeletingChannel] = useState<ConversationItem | null>(null);
  const [isDeletingChannel, setIsDeletingChannel] = useState(false);
  const [infoChannel, setInfoChannel] = useState<ConversationItem | null>(null);
  const [editingChannel, setEditingChannel] = useState<ConversationItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editTopic, setEditTopic] = useState('');
  const [isSavingChannel, setIsSavingChannel] = useState(false);

  const {
    activeConversation,
    activeConversationId,
    setActiveConversation,
    openCreateChannelModal,
  } = useChatStore();

  const messagesHref = `/projects/${projectId}/chat`;
  const isOnMessagesPage = pathname === messagesHref || pathname?.startsWith(`${messagesHref}/`);

  const activeChannelId = useMemo(() => {
    if (activeConversationId) return activeConversationId;
    const defaultChan = projectChannels.find((c) => c.isDefault);
    return defaultChan?.id ?? projectChannels[0]?.id ?? null;
  }, [activeConversationId, projectChannels]);

  const canManageChannels = hasProjectPermission(
    project?.permissions,
    PROJECT_PERMISSION.CHAT_MANAGE,
  );

  const teammates = useMemo(() => {
    const rawMembers = (project as { members?: Array<{
      id?: string;
      userId?: string;
      name?: string;
      avatar?: string | null;
      user?: { id?: string; name?: string; avatar?: string | null };
    }> } | undefined)?.members ?? [];

    return rawMembers
      .map((m) => ({
        id: m.user?.id || m.userId || m.id || '',
        name: m.user?.name || m.name || 'Member',
        avatar: m.user?.avatar || m.avatar || undefined,
      }))
      .filter((m) => Boolean(m.id) && m.id !== currentUser?.id);
  }, [project, currentUser?.id]);

  const isDirectConv = (conv: ConversationItem | null) =>
    conv?.type?.toLowerCase() === 'direct';

  const activeDirectPartnerId = useMemo(() => {
    if (!activeConversation || !isDirectConv(activeConversation)) return null;
    if (activeConversation.otherUser?.id) return activeConversation.otherUser.id;
    const rawParticipants = (
      activeConversation as ConversationItem & {
        participants?: Array<{ userId?: string; user?: { id?: string } }>;
      }
    ).participants;
    const other = rawParticipants?.find(
      (p) => (p.userId || p.user?.id) !== currentUser?.id
    );
    return other?.userId || other?.user?.id || null;
  }, [activeConversation, currentUser?.id]);

  const handleSelectChannel = (ch: ConversationItem) => {
    setActiveConversation(ch);
    if (!isOnMessagesPage) {
      router.push(messagesHref);
    }
  };

  const handleOpenEditChannel = (ch: ConversationItem) => {
    setEditingChannel(ch);
    setEditName(ch.name || '');
    setEditTopic(ch.topic || '');
  };

  const handleSaveEditChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedName = editName
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9_-]/g, '');
    if (!editingChannel || !normalizedName || isSavingChannel) return;
    setIsSavingChannel(true);
    try {
      const updated = await chatService.updateProjectChannel(
        projectId,
        editingChannel.id,
        {
          name: normalizedName,
          topic: editTopic.trim(),
        },
      );
      if (activeConversationId === editingChannel.id) {
        setActiveConversation({
          ...editingChannel,
          name: updated.name,
          topic: updated.topic,
        });
      }
      await queryClient.invalidateQueries({
        queryKey: CHAT_QUERY_KEYS.projectChannels(projectId),
      });
      toast.success('Channel updated');
      setEditingChannel(null);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update channel');
    } finally {
      setIsSavingChannel(false);
    }
  };

  const handleConfirmDeleteChannel = async () => {
    if (!deletingChannel) return;
    setIsDeletingChannel(true);
    try {
      await chatService.deleteProjectChannel(projectId, deletingChannel.id);
      toast.success(`Deleted #${deletingChannel.name || 'channel'}`);
      if (activeConversationId === deletingChannel.id) {
        setActiveConversation(null);
      }
      await queryClient.invalidateQueries({
        queryKey: CHAT_QUERY_KEYS.projectChannels(projectId),
      });
      setDeletingChannel(null);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete channel');
    } finally {
      setIsDeletingChannel(false);
    }
  };

  const handleSelectTeammate = async (member: { id: string; name: string; avatar?: string }) => {
    let conv: ConversationItem | undefined;
    try {
      conv = await createDirectMut.mutateAsync(member.id);
    } catch (_err) {
      /* Mutation error toast is handled by React Query / API layer */
      return;
    }
    if (conv) {
      setActiveConversation({
        ...conv,
        name: conv.name || member.name,
        avatar: conv.avatar || member.avatar || null,
        otherUser: conv.otherUser || {
          id: member.id,
          name: member.name,
          avatar: member.avatar || null,
        },
      });
    }
    if (!isOnMessagesPage) {
      router.push(messagesHref);
    }
  };

  return (
    <div className="flex flex-col gap-4 py-1">
      {/* 1. Project Channels */}
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center justify-between px-1.5 py-0.5">
          <span className="text-11 font-medium text-muted-foreground select-none">
            Channels
          </span>
          {canManageChannels && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openCreateChannelModal(projectId);
              }}
              aria-label="Create channel"
              title="Create channel"
              className="size-5 rounded-sm flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <Plus className="size-3.5 shrink-0" />
            </button>
          )}
        </div>

        {projectChannels.map((ch) => {
          const isActive =
            isOnMessagesPage &&
            !isDirectConv(activeConversation) &&
            activeChannelId === ch.id;
          return (
            <div
              key={ch.id}
              className={cn(
                'group/ch flex h-7 items-center rounded-md transition-colors w-full min-w-0',
                isActive
                  ? 'bg-muted text-foreground font-medium'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted/60 font-normal'
              )}
            >
              <button
                type="button"
                onClick={() => handleSelectChannel(ch)}
                className="flex flex-1 h-full items-center gap-1.5 px-2 text-12 cursor-pointer text-left min-w-0 outline-none"
              >
                <Hash className="size-3.5 shrink-0 opacity-70" />
                <span className="truncate">{ch.name || 'general'}</span>
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    onClick={(e) => e.stopPropagation()}
                    aria-label={`Channel options for ${ch.name || 'channel'}`}
                    className="size-5 mr-1 flex items-center justify-center rounded-sm text-muted-foreground hover:text-foreground hover:bg-foreground/10 opacity-0 group-hover/ch:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 transition-colors cursor-pointer shrink-0 outline-none"
                  >
                    <MoreHorizontal className="size-3" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44 p-1">
                  <DropdownMenuItem
                    onClick={() => setInfoChannel(ch)}
                    className="flex items-center gap-2 text-12 cursor-pointer rounded-md"
                  >
                    <Info className="size-3.5 text-muted-foreground shrink-0" />
                    <span>Channel info</span>
                  </DropdownMenuItem>
                  {canManageChannels && (
                    <DropdownMenuItem
                      onClick={() => handleOpenEditChannel(ch)}
                      className="flex items-center gap-2 text-12 cursor-pointer rounded-md"
                    >
                      <Pencil className="size-3.5 text-muted-foreground shrink-0" />
                      <span>Edit channel</span>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    onClick={async () => {
                      try {
                        const url = `${window.location.origin}${messagesHref}`;
                        await navigator.clipboard.writeText(url);
                        toast.success('Link copied');
                      } catch (_err) {
                        toast.error('Failed to copy link');
                      }
                    }}
                    className="flex items-center gap-2 text-12 cursor-pointer rounded-md"
                  >
                    <Link2 className="size-3.5 text-muted-foreground shrink-0" />
                    <span>Copy link</span>
                  </DropdownMenuItem>
                  {canManageChannels && (
                    <DropdownMenuItem
                      onClick={() => setDeletingChannel(ch)}
                      className="flex items-center gap-2 text-12 text-destructive focus:text-destructive focus:bg-destructive/10 cursor-pointer rounded-md"
                    >
                      <Trash2 className="size-3.5 text-destructive shrink-0" />
                      <span>Delete channel</span>
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        })}
      </div>

      {/* 2. Project-Scoped Direct Messages (Teammates in this project only) */}
      {teammates.length > 0 && (
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center justify-between px-1.5 py-0.5">
            <span className="text-11 font-medium text-muted-foreground select-none">
              Direct messages
            </span>
          </div>

          {teammates.map((member) => {
            const isActive = isOnMessagesPage && activeDirectPartnerId === member.id;
            return (
              <button
                key={member.id}
                type="button"
                disabled={createDirectMut.isPending}
                onClick={() => handleSelectTeammate(member)}
                className={cn(
                  'flex h-7 items-center gap-2 rounded-md px-2 text-12 transition-colors cursor-pointer text-left w-full min-w-0',
                  isActive
                    ? 'bg-muted text-foreground font-medium'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/60 font-normal'
                )}
              >
                <Avatar className="size-4 shrink-0">
                  <AvatarImage src={member.avatar} alt={member.name} />
                  <AvatarFallback className="text-9 font-medium bg-muted text-foreground">
                    {member.name.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span className="truncate">{member.name}</span>
              </button>
            );
          })}
        </div>
      )}

      <ConfirmDeleteDialog
        open={Boolean(deletingChannel)}
        onOpenChange={(next) => {
          if (!next) setDeletingChannel(null);
        }}
        title="Delete channel"
        description={`Delete "#${deletingChannel?.name || 'channel'}"? All messages in this channel will be removed.`}
        isLoading={isDeletingChannel}
        onConfirm={handleConfirmDeleteChannel}
      />

      {/* Channel Info Dialog */}
      <Dialog
        open={Boolean(infoChannel)}
        onOpenChange={(next) => {
          if (!next) setInfoChannel(null);
        }}
      >
        <DialogContent className="sm:max-w-sm p-5 gap-3">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-1.5 text-14 font-semibold">
              <Hash className="size-4 text-muted-foreground shrink-0" />
              <span className="truncate">{infoChannel?.name || 'channel'}</span>
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2.5 text-12">
            <div>
              <p className="text-11 font-medium text-muted-foreground mb-1">
                Description
              </p>
              <p className="text-foreground leading-relaxed">
                {infoChannel?.topic || 'No description'}
              </p>
            </div>
            <div className="pt-2 border-t border-border flex items-center justify-between gap-2 text-11 text-muted-foreground tabular-nums">
              <span>
                {typeof infoChannel?.memberCount === 'number'
                  ? `${infoChannel.memberCount} members`
                  : 'Project channel'}
              </span>
              {canManageChannels && infoChannel && (
                <button
                  type="button"
                  onClick={() => {
                    const target = infoChannel;
                    setInfoChannel(null);
                    handleOpenEditChannel(target);
                  }}
                  className="text-11 font-medium text-foreground hover:text-primary transition-colors cursor-pointer"
                >
                  Edit channel
                </button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Channel Dialog */}
      <Dialog
        open={Boolean(editingChannel)}
        onOpenChange={(next) => {
          if (!next) setEditingChannel(null);
        }}
      >
        <DialogContent className="sm:max-w-md p-0 gap-0 overflow-hidden">
          <DialogHeader className="px-5 pt-4 pb-2">
            <DialogTitle className="text-14 font-semibold">
              Edit channel
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveEditChannel}>
            <div className="px-5 py-3 space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="edit-channel-name" className="text-12 font-medium">
                  Name <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="edit-channel-name"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  maxLength={50}
                  autoFocus
                  className="h-8 text-13"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-channel-topic" className="text-12 font-medium">
                  Description
                </Label>
                <Textarea
                  id="edit-channel-topic"
                  value={editTopic}
                  onChange={(e) => setEditTopic(e.target.value)}
                  placeholder="What is this channel about?"
                  rows={3}
                  className="text-13 resize-none min-h-[76px]"
                />
              </div>
            </div>
            <DialogFooter className="px-5 pt-2 pb-4 flex-row justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditingChannel(null)}
                disabled={isSavingChannel}
                className="h-8 text-12"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={!editName.trim() || isSavingChannel}
                className="h-8 text-12"
              >
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
