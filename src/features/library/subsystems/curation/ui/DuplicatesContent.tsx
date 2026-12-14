'use client';

import React, { useState, useMemo } from 'react';
import { GitMerge, Layers, CheckSquare, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { Badge } from '@/shared/components/ui/badge';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import {
  ContentSkeleton,
  DuplicatesStackIllustration,
} from '@/features/library/ui/primitives/LibraryIllustrations';
import {
  useDuplicateGroups,
  useDismissDuplicatesMutation,
  useMergeDuplicates,
  clearGroupMergeDraft,
  computeDuplicateSetKey,
  getDeterministicDuplicateGroupKey,
  getGroupMergeDraft,
} from '@/features/library/subsystems/curation/core/curation.coordinator';
import { useLibraryUIStore } from '@/features/library/core/store/ui.store';
import {
  extractExplicitUserMergeOverrides,
  selectBestMasterItemId,
} from '@/features/library/subsystems/curation/core/curation.view-model';
import {
  useLibraryCommandStore,
  createMergeDuplicatesCommand,
} from '@/features/library/core/manager/command.manager';
import {
  useBatchRestoreItemsMutation,
  useUpdateLibraryItemMutation,
} from '@/features/library/core/coordinator/item-action.coordinator';
import type { Item, DuplicateGroup } from '@/features/library/types/core.types';
import { DuplicateGroupCard } from './DuplicateGroupCard';

function getDeterministicGroupKey(group: DuplicateGroup): string {
  return getDeterministicDuplicateGroupKey(group);
}

function toggleSetMember(prev: Set<string>, key: string): Set<string> {
  const next = new Set(prev);
  if (!next.delete(key)) next.add(key);
  return next;
}

interface DuplicatesContentProps {
  spaceId?: string;
  canEdit?: boolean;
  onMergeGroup?: (group: DuplicateGroup, groupKey: string) => Promise<void> | void;
  onDismissGroup?: (groupKey: string) => Promise<void> | void;
  onSelectedGroupChange?: (
    group: DuplicateGroup | null,
    groupKey: string | null,
    dismissGroup: (groupKey: string) => Promise<void> | void,
    openMerge: (group: DuplicateGroup, groupKey?: string) => void,
  ) => void;
}

export function DuplicatesContent({
  spaceId = 'user',
  canEdit = true,
  onMergeGroup,
  onDismissGroup,
  onSelectedGroupChange,
}: DuplicatesContentProps) {
  const activeItemId = useLibraryUIStore((s) => s.activeItemId);
  const setActiveItem = useLibraryUIStore((s) => s.setActiveItem);
  const openModal = useLibraryUIStore((s) => s.openModal);

  const { data, isLoading, isError, error } = useDuplicateGroups(spaceId);
  const dismissMutation = useDismissDuplicatesMutation(spaceId);
  const mergeMutation = useMergeDuplicates(spaceId);
  const restoreMutation = useBatchRestoreItemsMutation(spaceId);
  const updateItemMutation = useUpdateLibraryItemMutation(spaceId);
  const executeCommand = useLibraryCommandStore((s) => s.executeCommand);

  const [dismissedGroupKeys, setDismissedGroupKeys] = useState<Set<string>>(new Set());
  const [selectedGroupKey, setSelectedGroupKey] = useState<string | null>(null);
  const [selectedGroupKeys, setSelectedGroupKeys] = useState<Set<string>>(new Set());
  const [expandedDiffGroupKeys, setExpandedDiffGroupKeys] = useState<Set<string>>(new Set());
  const [isBatchProcessing, setIsBatchProcessing] = useState(false);

  const rawGroups: DuplicateGroup[] = useMemo(() => data?.duplicateGroups || [], [data]);

  const activeGroups = useMemo(
    () => rawGroups.filter((g) => !dismissedGroupKeys.has(getDeterministicGroupKey(g))),
    [rawGroups, dismissedGroupKeys],
  );

  const activeGroupByKey = useMemo(() => {
    const map = new Map<string, DuplicateGroup>();
    activeGroups.forEach((g) => map.set(getDeterministicGroupKey(g), g));
    return map;
  }, [activeGroups]);

  const selectedGroup = useMemo(() => {
    if (activeGroups.length === 0) return null;
    if (selectedGroupKey) {
      const found = activeGroupByKey.get(selectedGroupKey);
      if (found) return found;
    }
    return activeGroups[0] || null;
  }, [activeGroups, activeGroupByKey, selectedGroupKey]);

  const toggleGroupSelect = React.useCallback((groupKey: string) => {
    setSelectedGroupKeys((prev) => toggleSetMember(prev, groupKey));
  }, []);

  const selectAllHighConfidence = React.useCallback(() => {
    const highConfKeys = activeGroups
      .filter((g) => g.confidence === 'high')
      .map((g) => getDeterministicGroupKey(g));
    setSelectedGroupKeys(new Set(highConfKeys));
  }, [activeGroups]);

  const toggleInlineDiff = React.useCallback((groupKey: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedDiffGroupKeys((prev) => toggleSetMember(prev, groupKey));
  }, []);

  const totalDuplicateItems = useMemo(
    () => activeGroups.reduce((acc, g) => acc + (g.items?.length || 0), 0),
    [activeGroups],
  );

  const prevSpaceIdRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (prevSpaceIdRef.current !== spaceId) {
      prevSpaceIdRef.current = spaceId;
      clearGroupMergeDraft();
    }
  }, [spaceId]);

  const handleDismissGroup = React.useCallback(
    async (groupKey: string) => {
      const targetGroup = activeGroupByKey.get(groupKey);
      const itemIds = (targetGroup?.items || [])
        .map((it) => it.id)
        .filter((id): id is string => Boolean(id));

      clearGroupMergeDraft(groupKey);

      try {
        if (onDismissGroup) {
          await onDismissGroup(groupKey);
        } else if (itemIds.length >= 2) {
          await dismissMutation.mutateAsync(itemIds);
          toast.success('Dismissed duplicate group', { id: 'duplicate-group-action' });
        } else {
          toast.error('Cannot dismiss a duplicate group with fewer than 2 items', {
            id: 'duplicate-group-action',
          });
          return;
        }
        setDismissedGroupKeys((prev) => new Set(prev).add(groupKey));
      } catch (_err) {
        toast.error('Failed to dismiss duplicate group', { id: 'duplicate-group-action' });
      }
    },
    [activeGroupByKey, dismissMutation, onDismissGroup],
  );

  const handleOpenMerge = React.useCallback(
    (group: DuplicateGroup, explicitKey?: string) => {
      const items = (group.items || []) as Item[];
      if (items.length < 2) {
        toast.info('This group has only one item', { id: 'duplicate-group-action' });
        return;
      }
      const targetKey = explicitKey || getDeterministicGroupKey(group) || selectedGroupKey || '';
      openModal('MERGE_DUPLICATES', {
        duplicates: items,
        recommendedMasterId: group.recommendedMasterId,
        onDismissDuplicate: () => {
          if (targetKey) {
            void handleDismissGroup(targetKey);
          }
        },
      });
    },
    [handleDismissGroup, openModal, selectedGroupKey],
  );

  const handleClearGroupSelection = React.useCallback(() => {
    setSelectedGroupKeys(new Set());
  }, []);

  const handleBatchDismissSelected = React.useCallback(async () => {
    const keys = Array.from(selectedGroupKeys);
    if (keys.length === 0 || !canEdit || isBatchProcessing) return;

    setIsBatchProcessing(true);
    try {
      await Promise.all(keys.map((key) => handleDismissGroup(key)));
      setSelectedGroupKeys(new Set());
    } finally {
      setIsBatchProcessing(false);
    }
  }, [selectedGroupKeys, canEdit, isBatchProcessing, handleDismissGroup]);

  const handleBatchMergeSelected = React.useCallback(async () => {
    const keys = Array.from(selectedGroupKeys);
    if (keys.length === 0 || !canEdit || isBatchProcessing) return;

    if (keys.length === 1 && !onMergeGroup) {
      const singleGroup = activeGroupByKey.get(keys[0]);
      if (singleGroup) {
        handleOpenMerge(singleGroup, keys[0]);
        setSelectedGroupKeys(new Set());
        return;
      }
    }

    setIsBatchProcessing(true);
    try {
      let mergedGroupsCount = 0;
      const batchPayloads: Array<{
        key: string;
        setKey: string;
        primaryItemId: string;
        duplicateItemIds: string[];
        overrides?: Record<string, unknown>;
      }> = [];
      for (const key of keys) {
        const group = activeGroupByKey.get(key);
        if (!group) continue;

        if (onMergeGroup) {
          await onMergeGroup(group, key);
          mergedGroupsCount++;
          continue;
        }

        const items = (group.items || []) as Item[];
        if (items.length < 2) continue;

        const setKey = computeDuplicateSetKey(items);
        const draft = getGroupMergeDraft(setKey) || getGroupMergeDraft(key);
        const masterId =
          (draft?.selectedMasterId && items.some((it) => it.id === draft.selectedMasterId)
            ? draft.selectedMasterId
            : undefined) ||
          group.recommendedMasterId ||
          selectBestMasterItemId(items) ||
          items[0]?.id;
        if (!masterId) continue;

        const duplicateItemIds = items
          .map((it) => it.id)
          .filter((id): id is string => Boolean(id && id !== masterId));
        if (duplicateItemIds.length === 0) continue;

        const overrides = draft?.fieldOverrides
          ? extractExplicitUserMergeOverrides(items, masterId, draft.fieldOverrides)
          : undefined;

        batchPayloads.push({
          key,
          setKey,
          primaryItemId: masterId,
          duplicateItemIds,
          ...(overrides && Object.keys(overrides).length > 0 ? { overrides } : {}),
        });
      }

      for (const p of batchPayloads) {
        const group = activeGroupByKey.get(p.key) || activeGroupByKey.get(p.setKey);
        const masterItem = (group?.items || []).find((it) => it.id === p.primaryItemId);
        if (!masterItem) continue;
        const cmd = createMergeDuplicatesCommand({
          primaryItem: masterItem,
          duplicateIdsToDelete: p.duplicateItemIds,
          groupKey: p.key,
          fieldOverrides: p.overrides,
          items: group?.items || [],
          mergeMutation,
          restoreMutation,
          updateItemMutation,
          onExecuted: () => {
            clearGroupMergeDraft(p.key);
            clearGroupMergeDraft(p.setKey);
            setDismissedGroupKeys((prev) => new Set(prev).add(p.key));
          },
          onUndone: () => {
            setDismissedGroupKeys((prev) => {
              const next = new Set(prev);
              next.delete(p.key);
              return next;
            });
          },
        });
        const mergedOk = await executeCommand(
          cmd,
          batchPayloads.length > 1 ? { silentToast: batchPayloads.length > 3 } : undefined,
        )
          .then(() => true)
          .catch(() => false);
        if (mergedOk) mergedGroupsCount++;
      }

      if (mergedGroupsCount > 0 && batchPayloads.length > 3) {
        toast.success(`Merged ${mergedGroupsCount} duplicate groups`);
      }
      if (mergedGroupsCount > 0) setSelectedGroupKeys(new Set());
    } finally {
      setIsBatchProcessing(false);
    }
  }, [selectedGroupKeys, canEdit, isBatchProcessing, onMergeGroup, activeGroupByKey, handleOpenMerge, mergeMutation, executeCommand, restoreMutation, updateItemMutation]);

  React.useEffect(() => {
    if (!onSelectedGroupChange) return;
    const effectiveKey = selectedGroup ? getDeterministicGroupKey(selectedGroup) : null;
    onSelectedGroupChange(selectedGroup, effectiveKey, handleDismissGroup, handleOpenMerge);
  }, [handleDismissGroup, handleOpenMerge, onSelectedGroupChange, selectedGroup]);

  if (isLoading) {
    return (
      <div className="p-6">
        <ContentSkeleton rowCount={8} />
      </div>
    );
  }

  if (isError) {
    return (
      <WorkspaceErrorState
        title="Unable to load duplicates"
        description="An issue occurred while scanning for duplicate references in your library."
        error={error || new Error('Internal Server Error')}
      />
    );
  }

  if (activeGroups.length === 0) {
    return (
      <div className="flex-1 w-full h-full min-h-[440px] flex flex-col items-center justify-center p-8 text-center select-none bg-background">
        <div className="workspace-library-illustration mb-6 flex items-center justify-center">
          <DuplicatesStackIllustration />
        </div>
        <h3 className="text-16 font-semibold text-foreground mb-2 tracking-tight">
          No duplicate items
        </h3>
        <p className="text-13 text-foreground max-w-[420px] leading-relaxed font-normal">
          Your library is completely clean. No duplicate papers or matching identifiers detected.
        </p>
      </div>
    );
  }

  const currentSelectedKey = selectedGroup
    ? getDeterministicGroupKey(selectedGroup)
    : activeGroups[0]
      ? getDeterministicGroupKey(activeGroups[0])
      : '';

  return (
    <div className="h-full w-full overflow-y-auto scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden min-h-0 bg-background">
      <div className="max-w-5xl mx-auto p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-md border border-border bg-card">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-md bg-primary/10 flex items-center justify-center text-primary">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-13 font-semibold text-foreground">
                Detected {activeGroups.length} duplicate {activeGroups.length === 1 ? 'group' : 'groups'}
              </h2>
              <p className="text-12 text-foreground">
                Found {totalDuplicateItems} items with matching identifiers or titles.
              </p>
            </div>
          </div>

          {activeGroups.some((g) => g.confidence === 'high') && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={selectAllHighConfidence}
              className="h-8 px-2.5 text-12 gap-1.5 cursor-pointer"
            >
              <CheckSquare className="size-3.5" />
              <span>Select High Confidence</span>
            </Button>
          )}
        </div>

        {selectedGroupKeys.size > 0 && (
          <div
            role="region"
            aria-label="Selected duplicate groups batch actions"
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-md border border-primary/40 bg-primary/5"
          >
            <div className="flex items-center gap-2 text-12 font-medium text-foreground">
              <Badge variant="default" className="h-5 px-2 text-11 font-mono">
                {selectedGroupKeys.size}
              </Badge>
              <span>
                {selectedGroupKeys.size === 1
                  ? '1 duplicate group selected'
                  : `${selectedGroupKeys.size} duplicate groups selected`}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {canEdit && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    disabled={isBatchProcessing || mergeMutation.isPending}
                    onClick={() => void handleBatchMergeSelected()}
                    className="h-8 px-3 text-12 gap-1.5 font-medium cursor-pointer"
                  >
                    <GitMerge className="size-3.5" />
                    <span>Merge Selected</span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isBatchProcessing || dismissMutation.isPending}
                    onClick={() => void handleBatchDismissSelected()}
                    className="h-8 px-2.5 text-12 cursor-pointer"
                  >
                    Dismiss Selected
                  </Button>
                </>
              )}

              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isBatchProcessing}
                onClick={handleClearGroupSelection}
                className="h-8 px-2 text-12 gap-1 text-foreground hover:bg-muted cursor-pointer"
              >
                <X className="size-3.5" />
                <span>Clear Selection</span>
              </Button>
            </div>
          </div>
        )}

        <div className="space-y-4">
          {activeGroups.map((group, groupIdx) => {
            const groupKey = getDeterministicGroupKey(group);
            return (
              <DuplicateGroupCard
                key={groupKey}
                group={group}
                groupIdx={groupIdx}
                groupKey={groupKey}
                spaceId={spaceId}
                canEdit={canEdit}
                activeItemId={activeItemId}
                isSelectedGroup={currentSelectedKey === groupKey || selectedGroupKeys.has(groupKey)}
                isChecked={selectedGroupKeys.has(groupKey)}
                isDiffExpanded={expandedDiffGroupKeys.has(groupKey)}
                onSelectGroup={(key, e) => {
                  if (e.metaKey || e.ctrlKey) {
                    toggleGroupSelect(key);
                  } else if (e.shiftKey) {
                    selectAllHighConfidence();
                  }
                  setSelectedGroupKey(key);
                }}
                onToggleChecked={toggleGroupSelect}
                onToggleInlineDiff={toggleInlineDiff}
                onDismissGroup={(key) => void handleDismissGroup(key)}
                onOpenMerge={handleOpenMerge}
                onSelectItem={(key, itemId) => {
                  setSelectedGroupKey(key);
                  setActiveItem(itemId);
                }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default DuplicatesContent;
