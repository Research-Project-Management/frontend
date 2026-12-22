'use client';

import { ClipboardCheck, LockKeyhole } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PageContent, PageLayout } from '@/shared/components/layout/PageLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { Button } from '@/shared/components/ui/button';
import { Textarea } from '@/shared/components/ui/textarea';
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
      <PageHeader title="Closeout" icon={ClipboardCheck} />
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
          <p className="text-13 text-muted-foreground">Unable to load closeout.</p>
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
    <div className="space-y-6 pb-8">
      <section className="rounded-md border border-border bg-background p-5">
        <div className="flex items-start gap-3">
          <LockKeyhole className="mt-0.5 size-4 shrink-0 text-muted-foreground" strokeWidth={1.7} />
          <div>
            <h2 className="text-14 font-semibold text-foreground">
              {hasCloseout ? 'Project closed out' : 'Closeout record'}
            </h2>
            <p className="mt-1 text-13 leading-5 text-muted-foreground">
              Record the final outcome of the research project here. Saving a draft is
              available at any time; completing closeout requires the Project state to be Completed.
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-4 rounded-md border border-border bg-background p-5">
        <label className="block space-y-1.5">
          <span className="text-12 font-medium text-foreground">Final summary</span>
          <Textarea disabled={!canManageCloseout} value={summary} onChange={(event) => setSummary(event.target.value)} placeholder="Summarize what the project established." rows={5} />
        </label>
        <label className="block space-y-1.5">
          <span className="text-12 font-medium text-foreground">Outcomes and conclusions</span>
          <Textarea disabled={!canManageCloseout} value={outcomes} onChange={(event) => setOutcomes(event.target.value)} placeholder="Capture conclusions, limitations, and next steps." rows={5} />
        </label>
        <label className="block space-y-1.5">
          <span className="text-12 font-medium text-foreground">Deliverables</span>
          <span className="block text-12 text-muted-foreground">One deliverable per line.</span>
          <Textarea disabled={!canManageCloseout} value={deliverables} onChange={(event) => setDeliverables(event.target.value)} placeholder="Final paper\nDataset\nReproducible experiment" rows={5} />
        </label>
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
          <Button type="button" variant="outline" size="sm" disabled={!canManageCloseout || saveMutation.isPending} onClick={() => saveMutation.mutate(false)}>
            Save draft
          </Button>
          <Button type="button" size="sm" disabled={!canManageCloseout || !isCompleted || saveMutation.isPending} onClick={() => saveMutation.mutate(true)}>
            {hasCloseout ? 'Update closeout' : 'Complete closeout'}
          </Button>
        </div>
        {!isCompleted && (
          <p className="text-right text-12 text-muted-foreground">
            Move the project to Completed before completing its closeout.
          </p>
        )}
        {!canManageCloseout && (
          <p className="text-right text-12 text-muted-foreground">
            You can view this closeout record, but only project managers can edit it.
          </p>
        )}
      </section>
    </div>
  );
}
