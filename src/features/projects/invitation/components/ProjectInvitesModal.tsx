'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { Button } from '@/shared/components/ui/button';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import { ProjectAvatar } from '@/shared/components/icons';
import { useSpaceStore } from '@/features/shell/store/space.store';
import {
  useMyProjectInvitations,
  useAcceptProjectInvitation,
  useDeclineProjectInvitation,
} from '../hooks/use-project-invitations';
import type { ProjectInvitation } from '../types/invitation.types';

interface ProjectInvitesModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ProjectInvitesModal({
  open,
  onOpenChange,
}: ProjectInvitesModalProps) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);

  const { data: invitations = [], isLoading, isError, error, refetch } = useMyProjectInvitations();
  const acceptMutation = useAcceptProjectInvitation();
  const declineMutation = useDeclineProjectInvitation();

  const isBusy = acceptMutation.isPending || declineMutation.isPending;

  const handleAccept = async (inv: ProjectInvitation) => {
    setPendingId(inv.id);
    let res: Awaited<ReturnType<typeof acceptMutation.mutateAsync>> | undefined;
    try {
      res = await acceptMutation.mutateAsync(inv.id);
    } catch (_err) {
      // Error notification is handled by the mutation
    } finally {
      setPendingId(null);
    }
    if (!res) return;
    onOpenChange(false);
    if (res.projectId) {
      useSpaceStore.getState().setProjectSpace({
        id: res.projectId,
        name: inv.project?.name || 'Project',
        avatar: inv.project?.avatar ?? null,
      });
      router.push(`/projects/${encodeURIComponent(res.projectId)}/overview`);
    }
  };

  const handleDecline = async (inv: ProjectInvitation) => {
    setPendingId(inv.id);
    try {
      await declineMutation.mutateAsync(inv.id);
    } catch (_err) {
      // Error notification is handled by the mutation
    } finally {
      setPendingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-[600px] h-[min(520px,75vh)] flex flex-col gap-0 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-4 pr-12 shrink-0">
          <DialogTitle className="text-15 font-semibold text-foreground">
            Project invitations
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto px-6 pb-5">
          {isLoading ? (
            <div className="space-y-2.5">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="rounded-md border border-border p-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 flex-1 min-w-0">
                    <Skeleton className="size-8 rounded-md shrink-0" />
                    <div className="space-y-1.5 flex-1">
                      <Skeleton className="h-3.5 w-36 rounded-sm" />
                      <Skeleton className="h-3 w-24 rounded-sm opacity-70" />
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Skeleton className="h-8 w-16 rounded-md" />
                    <Skeleton className="h-8 w-16 rounded-md" />
                  </div>
                </div>
              ))}
            </div>
          ) : isError && invitations.length === 0 ? (
            <div className="h-full flex items-center justify-center">
              <WorkspaceErrorState
                isCompact
                title="Unable to load invitations"
                error={error}
                action={
                  <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>
                    Retry
                  </Button>
                }
              />
            </div>
          ) : invitations.length === 0 ? (
            <div className="h-full flex items-center justify-center">
              <WorkspaceEmptyState
                isCompact
                variant="projects"
                title="No pending invitations"
                description="Invitations from other users will appear here."
                className="py-6"
              />
            </div>
          ) : (
            <div className="divide-y divide-border">
              {invitations.map((inv) => {
                const isRowAccepting = acceptMutation.isPending && pendingId === inv.id;
                const isRowDeclining = declineMutation.isPending && pendingId === inv.id;

                return (
                  <div
                    key={inv.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ProjectAvatar
                        avatar={inv.project?.avatar}
                        name={inv.project?.name || 'Project'}
                        id={inv.projectId}
                        size="md"
                        className="size-8 rounded-md shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-13 font-medium text-foreground truncate">
                          {inv.project?.name}
                        </p>
                        <p className="text-12 text-muted-foreground truncate mt-0.5">
                          {inv.inviter?.name
                            ? `Invited by ${inv.inviter.name} · ${inv.role.charAt(0).toUpperCase()}${inv.role.slice(1)}`
                            : `${inv.role.charAt(0).toUpperCase()}${inv.role.slice(1)}`}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => handleDecline(inv)}
                        className="h-8 text-12 rounded-md text-muted-foreground hover:text-destructive"
                      >
                        {isRowDeclining ? (
                          <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                        ) : (
                          'Decline'
                        )}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => handleAccept(inv)}
                        className="h-8 text-12 rounded-md"
                      >
                        {isRowAccepting ? (
                          <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                        ) : (
                          'Accept'
                        )}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default ProjectInvitesModal;
