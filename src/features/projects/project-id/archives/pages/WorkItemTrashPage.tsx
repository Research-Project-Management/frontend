'use client';

import { RotateCcw, Trash2 } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { ProjectArchiveService } from '../services/archive.service';
import { getCanonicalSpaceId } from '@/shared/lib/space-scope';

export default function WorkItemTrashPage({ spaceId }: { spaceId?: string } = {}) {
  const { spaceId: routeSpaceId = '' } = useParams<{ spaceId: string }>();
  const resolvedSpaceId = spaceId || routeSpaceId || getCanonicalSpaceId() || '';
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['work-item-trash', resolvedSpaceId],
    queryFn: () => ProjectArchiveService.getTrash(resolvedSpaceId, ''),
    enabled: Boolean(resolvedSpaceId),
  });
  const restore = useMutation({
    mutationFn: (id: string) => ProjectArchiveService.restoreTrash(resolvedSpaceId, [id]),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['work-item-trash', resolvedSpaceId] });
      void queryClient.invalidateQueries({ queryKey: ['work-items'] });
      toast.success(result.message);
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to restore work item'),
  });
  const workItems = query.data?.workItems ?? [];

  return (
    <div className="flex h-full flex-col overflow-hidden bg-background">
      <header className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-border px-4">
        <div className="flex items-center gap-2 text-13 font-semibold">
          <Trash2 className="size-4" />
          Trash
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={workItems.length === 0}
          onClick={() => toast.info('Empty trash is not available yet')}
          className="h-8 px-3 rounded-md font-medium text-13"
        >
          Empty Trash
        </Button>
      </header>
      <div className="flex-1 overflow-y-auto p-4">
        {workItems.length === 0 ? (
          <EmptyState title="Trash is empty" description="Deleted work items will appear here and can be restored." />
        ) : (
          <div className="divide-y divide-border rounded-md border border-border">
            {workItems.map((item) => (
              <div key={item.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-13 text-foreground">{item.title}</p>
                  <p className="text-11 text-muted-foreground">Deleted {item.archivedAt ? new Date(item.archivedAt).toLocaleString() : ''}</p>
                </div>
                <Button type="button" variant="ghost" size="sm" disabled={restore.isPending} onClick={() => restore.mutate(item.id)}>
                  <RotateCcw className="mr-1.5 size-3.5" /> Restore
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
