'use client';

import React, { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  useActiveAiSpace,
  useAiSpaceMemoryQuery,
  useClearAiSpaceMemory,
  useDeleteAiSpaceMemory,
  useUpsertAiSpaceMemory,
  type SpaceMemoryEntry,
} from '@/features/ai';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { Input } from '@/shared/components/ui/input';
import { Textarea } from '@/shared/components/ui/textarea';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';

export function AiMemoryTab() {
  const { spaceId, projectName, isProject } = useActiveAiSpace();
  const { data: entries = [], isLoading } = useAiSpaceMemoryQuery(spaceId);
  const upsertMemory = useUpsertAiSpaceMemory(spaceId);
  const deleteMemory = useDeleteAiSpaceMemory(spaceId);
  const clearMemory = useClearAiSpaceMemory(spaceId);

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [draftKey, setDraftKey] = useState('');
  const [draftValue, setDraftValue] = useState('');

  const scopeLabel = isProject
    ? `Project: ${projectName || 'Active project'}`
    : 'Personal space';

  const openCreate = () => {
    setEditingKey(null);
    setDraftKey('');
    setDraftValue('');
    setIsDialogOpen(true);
  };

  const openEdit = (entry: SpaceMemoryEntry) => {
    setEditingKey(entry.key);
    setDraftKey(entry.key);
    setDraftValue(entry.value);
    setIsDialogOpen(true);
  };

  const handleSave = async () => {
    const cleanKey = (editingKey ?? draftKey).trim();
    const cleanValue = draftValue.trim();
    if (!cleanKey) {
      toast.error('Preference key is required');
      return;
    }
    if (!cleanValue) {
      toast.error('Preference value is required');
      return;
    }
    await upsertMemory.mutateAsync({ key: cleanKey, value: cleanValue });
    toast.success(editingKey ? 'Preference updated' : 'Preference saved', {
      id: 'ai-memory-save',
    });
    setIsDialogOpen(false);
  };

  const handleDelete = async (key: string) => {
    await deleteMemory.mutateAsync(key);
    toast.success('Preference deleted', { id: 'ai-memory-delete' });
  };

  const handleClearAll = async () => {
    await clearMemory.mutateAsync();
    toast.success('All space preferences cleared', { id: 'ai-memory-clear' });
  };

  const isBusy =
    upsertMemory.isPending || deleteMemory.isPending || clearMemory.isPending;

  return (
    <div className="w-full max-w-3xl mx-auto p-4 sm:p-6 md:p-8 space-y-4">
      <div className="pb-1 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <h3 className="text-14 font-semibold text-foreground tracking-tight">
              Space Memory
            </h3>
            <Badge variant="outline" className="text-11 font-normal">
              {scopeLabel}
            </Badge>
          </div>
          <p className="text-12 text-muted-foreground">
            Persistent key-value instructions and preferences injected for the assistant in this scope.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {entries.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={() => void handleClearAll()}
              className="h-8 text-12 rounded-md text-destructive hover:text-destructive"
            >
              Clear all
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            disabled={isBusy}
            onClick={openCreate}
            className="h-8 text-12 rounded-md"
          >
            <Plus className="size-3.5 mr-1" />
            Add preference
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="py-8 text-center text-12 text-muted-foreground">
          Loading space memory…
        </div>
      ) : entries.length === 0 ? (
        <WorkspaceEmptyState
          variant="ai"
          title="No space memory saved"
          description="Save citation styles, terminology conventions, or project guidelines, or use /remember key=value in chat."
          isCompact
          className="py-10"
        />
      ) : (
        <div className="divide-y divide-border rounded-md border border-border bg-card shadow-none">
          {entries.map((entry) => (
            <div
              key={entry.key}
              className="flex items-start justify-between gap-4 px-4 py-3"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-12 font-mono font-medium text-foreground truncate">
                  {entry.key}
                </p>
                <p className="text-12 text-muted-foreground whitespace-pre-wrap break-words">
                  {entry.value}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Button variant="ghost" size="icon"
                  type="button"
                  disabled={isBusy}
                  onClick={() => openEdit(entry)}
                  aria-label={`Edit ${entry.key}`}
                  className="p-0 size-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer disabled:opacity-40"
                >
                  <Pencil className="size-3.5" />
                </Button>
                <Button variant="ghost" size="icon"
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleDelete(entry.key)}
                  aria-label={`Delete ${entry.key}`}
                  className="p-0 size-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer disabled:opacity-40"
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog
        open={isDialogOpen}
        onOpenChange={(open) => {
          if (!open && !upsertMemory.isPending) setIsDialogOpen(false);
        }}
      >
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle className="text-15 font-semibold">
              {editingKey ? 'Edit preference' : 'Add preference'}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <label
                htmlFor="memory-key"
                className="block text-12 font-medium text-foreground"
              >
                Key
              </label>
              <Input
                id="memory-key"
                value={draftKey}
                disabled={Boolean(editingKey)}
                onChange={(e) => setDraftKey(e.target.value)}
                placeholder="e.g. citation_style or target_venue"
                className="h-8 text-12 font-mono bg-background"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="memory-value"
                className="block text-12 font-medium text-foreground"
              >
                Value
              </label>
              <Textarea
                id="memory-value"
                value={draftValue}
                onChange={(e) => setDraftValue(e.target.value)}
                rows={3}
                placeholder="e.g. Always format bibliographies in IEEE style."
                className="text-12 bg-background resize-none"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={upsertMemory.isPending}
              onClick={() => setIsDialogOpen(false)}
              className="h-8 text-12 rounded-md"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={upsertMemory.isPending}
              onClick={() => void handleSave()}
              className="h-8 text-12 rounded-md"
            >
              {upsertMemory.isPending ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
