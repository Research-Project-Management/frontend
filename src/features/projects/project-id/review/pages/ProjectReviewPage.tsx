'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronDown, CircleHelp, MessageSquare, SquareCheckBig, X } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { PageContent, PageLayout } from '@/shared/components/layout/PageLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { Button } from '@/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { Textarea } from '@/shared/components/ui/textarea';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { ApprovalService } from '../../settings/services/approval.service';

export default function ProjectReviewPage() {
  const { spaceId } = useParams<{ spaceId: string }>();
  const projectId = spaceId;
  const queryClient = useQueryClient();
  const [view, setView] = useState<'pending' | 'decided'>('pending');
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});
  const requestsQuery = useQuery({
    queryKey: ['project-approval-requests', projectId, view],
    queryFn: () => ApprovalService.listRequests(projectId, view),
    enabled: Boolean(projectId),
  });
  const decisionMutation = useMutation({
    mutationFn: ({ requestId, status, decisionNote }: {
      requestId: string;
      status: 'approved' | 'changes_requested' | 'rejected';
      decisionNote?: string;
    }) => ApprovalService.decideRequest(projectId, requestId, status, decisionNote),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['project-approval-requests', projectId] }),
        queryClient.invalidateQueries({ queryKey: ['work-items', projectId] }),
      ]);
      toast.success('Review decision recorded', { id: 'project-approval-decision' });
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Failed to record review decision', { id: 'project-approval-decision' });
    },
  });
  const requests = requestsQuery.data ?? [];

  return (
    <PageLayout>
      <PageHeader title="Review" icon={SquareCheckBig} />
      <PageContent maxWidth="lg">
        <div className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-14 font-semibold text-foreground">
                {view === 'pending' ? 'Pending transition requests' : 'Decided transition requests'}
              </h2>
              <p className="mt-0.5 text-12 text-muted-foreground">
                {view === 'pending'
                  ? 'Approve a requested transition or send the Work Item back for changes.'
                  : 'Review the decisions and notes recorded for previous requests.'}
              </p>
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 px-2.5 gap-1.5 text-12 font-medium cursor-pointer shrink-0"
                >
                  <span>{view === 'pending' ? 'Pending' : 'Decided'}</span>
                  <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-32">
                <DropdownMenuItem
                  onSelect={() => setView('pending')}
                  className={view === 'pending' ? 'font-medium bg-muted/60' : undefined}
                >
                  Pending
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => setView('decided')}
                  className={view === 'decided' ? 'font-medium bg-muted/60' : undefined}
                >
                  Decided
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {requestsQuery.isLoading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((idx) => (
                <Skeleton key={idx} className="h-28 w-full rounded-md" />
              ))}
            </div>
          ) : requests.length === 0 ? (
            <EmptyState
              variant="default"
              title={`No ${view} review requests`}
              description={
                view === 'pending'
                  ? 'Transition requests awaiting your review will appear here.'
                  : 'Completed review decisions will appear here.'
              }
            />
          ) : (
            <div className="space-y-3">
              {requests.map((request) => (
                <article key={request.id} className="rounded-md border border-border bg-background p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-12 font-medium text-muted-foreground">
                        {request.workItem.identifier || 'Work Item'}
                      </p>
                      <h3 className="mt-0.5 truncate text-14 font-semibold text-foreground">
                        {request.workItem.title}
                      </h3>
                      <p className="mt-2 text-13 text-muted-foreground">
                        {request.fromState.name} → {request.toState.name}
                      </p>
                      <p className="mt-1 text-12 text-muted-foreground">
                        Submitted by {request.requestedBy?.profile?.name || request.requestedBy?.email || 'project member'} · {new Date(request.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <span className="rounded-full border border-border px-2 py-1 text-11 font-medium text-muted-foreground">
                      {request.rule.approverRole || 'reviewer'} approval
                    </span>
                  </div>
                  {view === 'pending' && <Textarea
                    aria-label={`Decision note for ${request.workItem.title}`}
                    value={decisionNotes[request.id] ?? ''}
                    onChange={(event) =>
                      setDecisionNotes((current) => ({
                        ...current,
                        [request.id]: event.target.value,
                      }))
                    }
                    placeholder="Add a note for the requester (required when requesting changes or rejecting)"
                    className="mt-3 min-h-16 resize-y text-13"
                  />}
                  {view === 'pending' ? <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-3">
                    <Button
                      type="button"
                      size="sm"
                      disabled={decisionMutation.isPending}
                      onClick={() => decisionMutation.mutate({ requestId: request.id, status: 'approved', decisionNote: decisionNotes[request.id] })}
                      className="h-8 px-3 text-12 font-medium"
                    >
                      <Check className="mr-1.5 size-3.5" strokeWidth={1.8} />
                      Approve
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={decisionMutation.isPending || !(decisionNotes[request.id] ?? '').trim()}
                      onClick={() => decisionMutation.mutate({ requestId: request.id, status: 'changes_requested', decisionNote: decisionNotes[request.id] })}
                      className="h-8 px-3 text-12 font-medium"
                    >
                      <MessageSquare className="mr-1.5 size-3.5" strokeWidth={1.8} />
                      Request changes
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={decisionMutation.isPending || !(decisionNotes[request.id] ?? '').trim()}
                      onClick={() => decisionMutation.mutate({ requestId: request.id, status: 'rejected', decisionNote: decisionNotes[request.id] })}
                      className="h-8 px-3 text-12 font-medium text-destructive hover:text-destructive"
                    >
                      <X className="mr-1.5 size-3.5" strokeWidth={1.8} />
                      Reject
                    </Button>
                  </div> : <p className="mt-3 border-t border-border pt-3 text-12 text-muted-foreground">Decision: {request.status.replace('_', ' ')}{request.decisionNote ? ` — ${request.decisionNote}` : ''}</p>}
                </article>
              ))}
            </div>
          )}
        </div>
      </PageContent>
    </PageLayout>
  );
}
