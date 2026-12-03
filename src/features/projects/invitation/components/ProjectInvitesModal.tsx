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
import { PlaneEmptyState } from '@/shared/components/ui/PlaneEmptyState';
import { ProjectAvatar } from '@/shared/components/icons';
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

  const { data: invitations = [], isLoading } = useMyProjectInvitations();
  const acceptMutation = useAcceptProjectInvitation();
  const declineMutation = useDeclineProjectInvitation();

  const isBusy = acceptMutation.isPending || declineMutation.isPending;

  const handleAccept = async (inv: ProjectInvitation) => {
    setPendingId(inv.id);
    try {
      const res = await acceptMutation.mutateAsync(inv.id);
      onOpenChange(false);
      if (res?.projectId) {
        router.push(`/projects/${encodeURIComponent(res.projectId)}`);
      }
    } catch {
      // Error notification is handled by the mutation
    } finally {
      setPendingId(null);
    }
  };

  const handleDecline = async (inv: ProjectInvitation) => {
    setPendingId(inv.id);
    try {
      await declineMutation.mutateAsync(inv.id);
    } catch {
      // Error notification is handled by the mutation
    } finally {
      setPendingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="text-15 font-semibold text-foreground">
            Project invitations
          </DialogTitle>
        </DialogHeader>

        <div className="py-1">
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
          ) : invitations.length === 0 ? (
            <PlaneEmptyState
              isCompact
              variant="projects"
              title="No pending invitations"
              description="Invitations from other users will appear here."
              className="py-6"
            />
          ) : (
            <div className="divide-y divide-border max-h-[320px] overflow-y-auto">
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
                        <div className="flex items-center gap-1.5">
                          <span className="text-13 font-medium text-foreground truncate">
                            {inv.project?.name}
                          </span>
                          {inv.project?.identifier && (
                            <span className="text-11 font-mono px-1.5 py-0.5 rounded-md bg-muted text-muted-foreground shrink-0">
                              {inv.project.identifier}
                            </span>
                          )}
                        </div>
                        <p className="text-12 text-muted-foreground truncate mt-0.5">
                          {inv.inviter?.name
                            ? `Invited by ${inv.inviter.name} · ${inv.role}`
                            : `Role: ${inv.role}`}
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
