'use client';

import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Loader2, Plus, Search, Tag } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Input } from '@/shared/components/ui/input';
import { cn, getErrorMessage } from '@/shared/lib/utils';
import { LabelService } from '@/features/projects/project-id/settings/services/label.service';
import type { Label } from '@/shared/types/label.types';
import {
  useAssignedProjectLabels,
  useSyncProjectLabels,
} from '../../hooks/use-project';
import type { Project, ProjectLabelItem } from '../../types/project.types';

const TAG_COLOR_PRESETS = [
  '#0c66e4',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#64748b',
] as const;

export interface ManageProjectTagsModalProps {
  project: Project;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ManageProjectTagsModal({
  project,
  open,
  onOpenChange,
}: ManageProjectTagsModalProps) {
  const projectId = project.id || '';
  const queryClient = useQueryClient();
  const canManageTags = project.yourRole !== 'reviewer';

  const [search, setSearch] = useState('');
  const [newTagColor, setNewTagColor] = useState<string>(TAG_COLOR_PRESETS[0]);
  const [isCreatingTag, setIsCreatingTag] = useState(false);
  const [draftSelectedIds, setDraftSelectedIds] = useState<string[] | null>(null);

  const { data: assignedLabelsData, isLoading: isAssignedLoading } =
    useAssignedProjectLabels(projectId, open && Boolean(projectId));

  const { data: catalogLabelsData = [], isLoading: isCatalogLoading } = useQuery<Label[]>({
    queryKey: ['project-tag-catalog', projectId],
    queryFn: async () => {
      const [personalLabels, projectLabels] = await Promise.all([
        LabelService.list().catch(() => [] as Label[]),
        projectId
          ? LabelService.getProjectLabels(projectId).catch(() => [] as Label[])
          : Promise.resolve([] as Label[]),
      ]);
      const merged = new Map<string, Label>();
      for (const lbl of [...projectLabels, ...personalLabels]) {
        if (lbl?.id && !merged.has(lbl.id)) {
          merged.set(lbl.id, lbl);
        }
      }
      return Array.from(merged.values());
    },
    enabled: open && Boolean(projectId),
    staleTime: 30_000,
  });

  const syncLabelsMutation = useSyncProjectLabels();

  const initialAssignedList: ProjectLabelItem[] = useMemo(() => {
    if (Array.isArray(assignedLabelsData)) return assignedLabelsData;
    return Array.isArray(project.projectLabelsList) ? project.projectLabelsList : [];
  }, [assignedLabelsData, project.projectLabelsList]);

  const initialSelectedIds = useMemo(
    () => initialAssignedList.map((lbl) => lbl.id).filter(Boolean),
    [initialAssignedList],
  );

  const selectedIds = draftSelectedIds ?? initialSelectedIds;

  const allAvailableTags = useMemo(() => {
    const map = new Map<string, ProjectLabelItem>();
    for (const lbl of catalogLabelsData) {
      if (lbl?.id) {
        map.set(lbl.id, {
          id: lbl.id,
          name: lbl.name,
          color: lbl.color || '#64748b',
          description: lbl.description ?? undefined,
        });
      }
    }
    for (const lbl of initialAssignedList) {
      if (lbl?.id && !map.has(lbl.id)) {
        map.set(lbl.id, {
          id: lbl.id,
          name: lbl.name,
          color: lbl.color || '#64748b',
          description: lbl.description,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [catalogLabelsData, initialAssignedList]);

  const trimmedSearch = search.trim();
  const filteredTags = useMemo(() => {
    const q = trimmedSearch.toLowerCase();
    const list = q
      ? allAvailableTags.filter((tag) => tag.name.toLowerCase().includes(q))
      : allAvailableTags;
    const selectedSet = new Set(selectedIds);
    return [...list].sort((a, b) => {
      const aSelected = selectedSet.has(a.id) ? 0 : 1;
      const bSelected = selectedSet.has(b.id) ? 0 : 1;
      return aSelected - bSelected;
    });
  }, [allAvailableTags, trimmedSearch, selectedIds]);

  const exactMatchExists = useMemo(() => {
    if (!trimmedSearch) return true;
    const lower = trimmedSearch.toLowerCase();
    return allAvailableTags.some((tag) => tag.name.trim().toLowerCase() === lower);
  }, [allAvailableTags, trimmedSearch]);

  const hasChanges = useMemo(() => {
    if (draftSelectedIds === null) return false;
    if (draftSelectedIds.length !== initialSelectedIds.length) return true;
    const initialSet = new Set(initialSelectedIds);
    return draftSelectedIds.some((id) => !initialSet.has(id));
  }, [draftSelectedIds, initialSelectedIds]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setSearch('');
      setDraftSelectedIds(null);
    }
    onOpenChange(nextOpen);
  };

  const toggleTag = (tagId: string) => {
    if (!canManageTags) return;
    setDraftSelectedIds((prev) => {
      const current = prev ?? initialSelectedIds;
      return current.includes(tagId)
        ? current.filter((id) => id !== tagId)
        : [...current, tagId];
    });
  };

  const handleCreateAndSelectTag = async () => {
    if (!trimmedSearch || !projectId || !canManageTags || isCreatingTag) return;
    setIsCreatingTag(true);
    try {
      const created = await LabelService.createProjectLabel(projectId, {
        name: trimmedSearch,
        color: newTagColor,
        type: 'work_item',
      });
      await queryClient.invalidateQueries({ queryKey: ['project-tag-catalog', projectId] });
      await queryClient.invalidateQueries({ queryKey: ['labels'] });
      setDraftSelectedIds((prev) => {
        const current = prev ?? initialSelectedIds;
        return current.includes(created.id) ? current : [...current, created.id];
      });
      setSearch('');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err) || 'Failed to create tag', {
        id: 'project-tags-create-error',
      });
    } finally {
      setIsCreatingTag(false);
    }
  };

  const handleSave = () => {
    if (!projectId || !canManageTags) return;
    syncLabelsMutation.mutate(
      { projectId, labelIds: selectedIds },
      {
        onSuccess: () => {
          setDraftSelectedIds(null);
          onOpenChange(false);
        },
      },
    );
  };

  const isLoading = isAssignedLoading || isCatalogLoading;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        onClick={(e) => e.stopPropagation()}
        className="sm:max-w-[440px] p-0 gap-0 rounded-lg border border-border bg-background overflow-hidden shadow-raised-200"
      >
        <DialogHeader className="px-5 pt-4 pb-3 border-b border-border space-y-1">
          <DialogTitle className="text-15 font-semibold text-foreground tracking-tight">
            Manage project tags
          </DialogTitle>
          <DialogDescription className="text-12 text-muted-foreground">
            Assign tags to organize <span className="font-medium text-foreground">{project.name}</span>.
          </DialogDescription>
        </DialogHeader>

        <div className="p-4 space-y-3">
          {/* Search / Quick-create Bar */}
          <div className="relative flex items-center">
            <Search
              className="absolute left-2.5 size-3.5 text-muted-foreground pointer-events-none shrink-0"
              aria-hidden="true"
            />
            <Input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={canManageTags ? 'Search or create a tag...' : 'Search tags...'}
              aria-label="Search project tags"
              className="h-8 pl-8 pr-3 text-12 bg-background border-border placeholder:text-muted-foreground shadow-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>

          {/* Inline Create Tag Prompt */}
          {canManageTags && trimmedSearch && !exactMatchExists && (
            <div className="flex items-center justify-between gap-2 p-2 rounded-md border border-border bg-muted/40">
              <div className="flex items-center gap-1.5 min-w-0">
                <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Tag color">
                  {TAG_COLOR_PRESETS.map((hex) => {
                    const isPicked = newTagColor === hex;
                    return (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Select color ${hex}`}
                        onClick={() => setNewTagColor(hex)}
                        className={cn(
                          'size-4 rounded-full flex items-center justify-center cursor-pointer transition-transform outline-none focus-visible:ring-1 focus-visible:ring-ring',
                          isPicked && 'ring-2 ring-offset-1 ring-foreground',
                        )}
                        style={{ backgroundColor: hex }}
                      >
                        {isPicked && <Check className="size-2.5 text-primary-foreground" />}
                      </button>
                    );
                  })}
                </div>
                <span className="text-12 text-foreground truncate ml-1">
                  Create &ldquo;{trimmedSearch}&rdquo;
                </span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isCreatingTag}
                onClick={handleCreateAndSelectTag}
                className="h-7 px-2 text-11 font-medium shrink-0 cursor-pointer shadow-none"
              >
                {isCreatingTag ? (
                  <Loader2 className="size-3 animate-spin mr-1 shrink-0" />
                ) : (
                  <Plus className="size-3 mr-1 shrink-0" />
                )}
                Add
              </Button>
            </div>
          )}

          {/* Tag Selection List */}
          <div className="max-h-60 overflow-y-auto rounded-md border border-border divide-y divide-border/50">
            {isLoading && filteredTags.length === 0 ? (
              <div className="py-8 flex items-center justify-center gap-2 text-12 text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin shrink-0" />
                <span>Loading tags...</span>
              </div>
            ) : filteredTags.length === 0 ? (
              <div className="py-8 text-center text-12 text-muted-foreground">
                {trimmedSearch ? 'No matching tags found.' : 'No tags yet. Type above to create one.'}
              </div>
            ) : (
              filteredTags.map((tag) => {
                const isSelected = selectedIds.includes(tag.id);
                const tint = tag.color || '#64748b';
                return (
                  <div
                    key={tag.id}
                    role="checkbox"
                    aria-checked={isSelected}
                    aria-disabled={!canManageTags}
                    tabIndex={canManageTags ? 0 : -1}
                    onClick={() => canManageTags && toggleTag(tag.id)}
                    onKeyDown={(e) => {
                      if (!canManageTags) return;
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleTag(tag.id);
                      }
                    }}
                    className={cn(
                      'w-full flex items-center justify-between gap-2.5 px-3 py-2 text-left text-12 transition-colors outline-none focus-visible:bg-muted',
                      canManageTags ? 'hover:bg-muted/60 cursor-pointer' : 'cursor-default opacity-80',
                      isSelected && 'bg-muted/30 font-medium',
                    )}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Checkbox
                        checked={isSelected}
                        tabIndex={-1}
                        aria-hidden="true"
                        className="size-3.5 rounded-sm pointer-events-none shrink-0"
                      />
                      <Tag
                        className="size-3.5 shrink-0"
                        style={{ color: tint, fill: tint }}
                      />
                      <span className="truncate text-foreground">{tag.name}</span>
                    </span>
                    {isSelected && <Check className="size-3.5 text-primary shrink-0" />}
                  </div>
                );
              })
            )}
          </div>
        </div>

        <DialogFooter className="px-5 py-3 border-t border-border bg-background flex items-center justify-between sm:justify-between gap-2">
          <span className="text-11 font-mono tabular-nums text-muted-foreground">
            {selectedIds.length} {selectedIds.length === 1 ? 'tag' : 'tags'} selected
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleOpenChange(false)}
              className="h-8 px-3 text-12 font-medium rounded-md cursor-pointer shadow-none"
            >
              Cancel
            </Button>
            {canManageTags && (
              <Button
                type="button"
                size="sm"
                disabled={syncLabelsMutation.isPending || !hasChanges}
                onClick={handleSave}
                className="h-8 px-3.5 text-12 font-medium rounded-md cursor-pointer shadow-none"
              >
                {syncLabelsMutation.isPending && (
                  <Loader2 className="mr-1.5 size-3.5 animate-spin shrink-0" />
                )}
                Save changes
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default ManageProjectTagsModal;
