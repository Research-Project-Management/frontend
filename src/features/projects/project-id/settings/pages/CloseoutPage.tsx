'use client';

import { CheckCircle2, Info, ShieldCheck } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PageContent, PageLayout } from '@/shared/components/layout/PageLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { Button } from '@/shared/components/ui/button';
import { Textarea } from '@/shared/components/ui/textarea';
import { ErrorState } from '@/shared/components/ui/ErrorState';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { useProjectDetails } from '@/features/projects/shell/hooks/use-project';
import {
  hasProjectPermission,
  PROJECT_PERMISSION,
} from '@/features/projects/shell/utils/project-permission.util';
import { CloseoutService } from '../services/closeout.service';

export default function CloseoutPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const queryClient = useQueryClient();
  const { permissions } = useProjectDetails(projectId);
  const canManageCloseout = hasProjectPermission(
    permissions,
    PROJECT_PERMISSION.PROJECT_MANAGE_SETTINGS,
  );
  const query = useQuery({
    queryKey: ['project-closeout', projectId],
    queryFn: () => CloseoutService.get(projectId),
    enabled: Boolean(projectId),
  });
  return (
    <PageLayout>
      <PageHeader title="Closeout" icon={ShieldCheck} />
      <PageContent maxWidth="md">
        {query.isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-24 w-full rounded-md" />
            <Skeleton className="h-24 w-full rounded-md" />
            <Skeleton className="h-24 w-full rounded-md" />
          </div>
        ) : query.data ? (
          <CloseoutEditor
            key={query.data.closeout?.id ?? 'new'}
            projectId={projectId}
            closeout={query.data.closeout}
            isCompleted={query.data.projectState?.group === 'completed'}
            canManageCloseout={canManageCloseout}
            queryClient={queryClient}
          />
        ) : (
          <ErrorState
            title="Unable to load closeout"
            description="An issue occurred while loading closeout."
          />
        )}
      </PageContent>
    </PageLayout>
  );
}

function CloseoutEditor({
  projectId,
  closeout,
  isCompleted,
  canManageCloseout,
  queryClient,
}: {
  projectId: string;
  closeout: Awaited<ReturnType<typeof CloseoutService.get>>['closeout'];
  isCompleted: boolean;
  canManageCloseout: boolean;
  queryClient: ReturnType<typeof useQueryClient>;
}) {
  const [summary, setSummary] = useState(closeout?.summary ?? '');
  const [outcomes, setOutcomes] = useState(closeout?.outcomes ?? '');
  const [deliverables, setDeliverables] = useState(closeout?.deliverables.join('\n') ?? '');
  const hasCloseout = Boolean(closeout?.closedAt);
  const saveMutation = useMutation({
    mutationFn: (complete: boolean) =>
      CloseoutService.save(projectId, {
        summary,
        outcomes,
        deliverables: deliverables.split('\n').map((item) => item.trim()).filter(Boolean),
        complete,
      }),
    onSuccess: async (_, complete) => {
      await queryClient.invalidateQueries({ queryKey: ['project-closeout', projectId] });
      toast.success(complete ? 'Project closeout completed' : 'Closeout draft saved');
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to save project closeout'),
  });

  return (
    <div className="space-y-6 pb-10">
      <div className="space-y-1">
        <h2 className="text-14 font-semibold text-foreground">
          {hasCloseout ? 'Project closed out' : 'Closeout record'}
        </h2>
        <p className="text-12 text-muted-foreground leading-relaxed">
          Record the final outcome of the research project. You can save a draft at any time.
        </p>
      </div>

      {hasCloseout ? (
        <div className="flex items-center justify-between gap-2.5 rounded-md border border-border bg-muted/30 px-3.5 py-2.5 text-12 text-foreground">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="size-4 shrink-0 text-success" strokeWidth={1.75} />
            <span>This project has been closed out. You can still update the record below.</span>
          </div>
          {closeout?.closedAt && (
            <span className="text-11 text-muted-foreground tabular-nums shrink-0">
              {new Date(closeout.closedAt).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}
            </span>
          )}
        </div>
      ) : !isCompleted ? (
        <div className="flex items-center gap-2.5 rounded-md border border-border bg-muted/30 px-3.5 py-2.5 text-12 text-muted-foreground">
          <Info className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
          <span>Move the project state to Completed before completing its closeout.</span>
        </div>
      ) : null}

      <div className="space-y-5">
        <label className="block space-y-1.5">
          <span className="text-12 font-medium text-foreground">Final summary</span>
          <Textarea
            disabled={!canManageCloseout}
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
            placeholder="Summarize what the project established..."
            rows={4}
            className="bg-background text-13 resize-y"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-12 font-medium text-foreground">Outcomes and conclusions</span>
          <Textarea
            disabled={!canManageCloseout}
            value={outcomes}
            onChange={(event) => setOutcomes(event.target.value)}
            placeholder="Capture conclusions, limitations, and next steps..."
            rows={4}
            className="bg-background text-13 resize-y"
          />
        </label>

        <label className="block space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-12 font-medium text-foreground">Deliverables</span>
            <span className="text-11 text-muted-foreground">One per line</span>
          </div>
          <Textarea
            disabled={!canManageCloseout}
            value={deliverables}
            onChange={(event) => setDeliverables(event.target.value)}
            placeholder={'Final paper\nDataset\nReproducible experiment'}
            rows={4}
            className="bg-background text-13 resize-y"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <p className="text-12 text-muted-foreground">
          {!canManageCloseout
            ? 'Only project managers can edit this closeout record.'
            : ''}
        </p>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!canManageCloseout || saveMutation.isPending}
            onClick={() => saveMutation.mutate(false)}
            className="h-8 px-3 text-12"
          >
            Save draft
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!canManageCloseout || !isCompleted || saveMutation.isPending}
            onClick={() => saveMutation.mutate(true)}
            className="h-8 px-3 text-12"
          >
            {hasCloseout ? 'Update closeout' : 'Complete closeout'}
          </Button>
        </div>
      </div>
    </div>
  );
}
