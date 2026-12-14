'use client';

import type { Item } from '@/features/library/types/core.types';
import { extractExplicitUserMergeOverrides } from '@/features/library/subsystems/curation/domain/diff';
import { isRecord, asRecord } from '@/features/library/domain/type-guards';
import { mapBackendItem } from '@/features/library/domain/metadata/mapper';
import {
  cloneSnapshotValue,
  buildInverseMetadataPatch,
  PRE_CONVERSION_BIBLIOGRAPHIC_SCALAR_KEYS,
  buildPreConversionSnapshot,
} from '@/features/library/domain/metadata/field-schema';
import {
  type LibraryCommand,
  defineLibraryCommand,
  invokeDraftCacheClear,
  noteIdRemapRegistry,
  noteVersionRemapRegistry,
} from './command.engine';

export {
  cloneSnapshotValue,
  buildInverseMetadataPatch,
  PRE_CONVERSION_BIBLIOGRAPHIC_SCALAR_KEYS,
  buildPreConversionSnapshot,
};

interface TrashCommandOptions {
  itemIds: string[]; itemTitle?: string;
  deleteMutation: { mutateAsync: (ids: string[]) => Promise<unknown> };
  restoreMutation: { mutateAsync: (ids: string[]) => Promise<unknown> };
  onExecuted?: () => void; onUndone?: () => void;
}

export function createTrashCommand(options: TrashCommandOptions): LibraryCommand {
  const count = options.itemIds.length;
  return defineLibraryCommand(
    'trash',
    count === 1 ? 'Item moved to trash' : `Moved ${count} items to trash`,
    async () => { await options.deleteMutation.mutateAsync(options.itemIds); options.onExecuted?.(); },
    async () => { await options.restoreMutation.mutateAsync(options.itemIds); options.onUndone?.(); },
  );
}

interface RestoreCommandOptions {
  itemIds: string[]; itemTitle?: string;
  restoreMutation: { mutateAsync: (ids: string[]) => Promise<unknown> };
  deleteMutation: { mutateAsync: (ids: string[]) => Promise<unknown> };
  onExecuted?: () => void; onUndone?: () => void;
}

export function createRestoreCommand(options: RestoreCommandOptions): LibraryCommand {
  const count = options.itemIds.length;
  const description = count === 1 && options.itemTitle ? `Restored "${options.itemTitle}"` : count === 1 ? 'Restored 1 item' : `Restored ${count} items`;
  return defineLibraryCommand(
    'restore',
    description,
    async () => { await options.restoreMutation.mutateAsync(options.itemIds); options.onExecuted?.(); },
    async () => { await options.deleteMutation.mutateAsync(options.itemIds); options.onUndone?.(); },
  );
}

interface MoveItemsCommandOptions {
  itemIds: string[]; sourceCollectionId: string | null; targetCollectionId: string | null;
  targetCollectionName?: string; previousCollectionsByItem?: Map<string, string[]>;
  onUndoMove?: () => Promise<void>;
  detachMutation?: { mutateAsync: (args: { collectionId: string; itemIds: string[] }) => Promise<unknown> };
  assignMutation?: { mutateAsync: (args: { collectionId: string; itemIds: string[] }) => Promise<unknown> };
  moveMutation: { mutateAsync: (args: { targetCollectionId: string | null; itemIds: string[]; sourceCollectionId?: string | null; spaceId?: string }) => Promise<unknown> };
  spaceId?: string; onExecuted?: () => void; onUndone?: () => void;
}

export function createMoveItemsCommand(options: MoveItemsCommandOptions): LibraryCommand {
  const count = options.itemIds.length;
  const destName = options.targetCollectionName || 'collection';
  return defineLibraryCommand(
    'move',
    `Moved ${count} ${count === 1 ? 'item' : 'items'} to ${destName}`,
    async () => {
      await options.moveMutation.mutateAsync({
        targetCollectionId: options.targetCollectionId,
        itemIds: options.itemIds,
        sourceCollectionId: options.sourceCollectionId,
        spaceId: options.spaceId,
      });
      options.onExecuted?.();
    },
    async () => {
      if (options.onUndoMove) { await options.onUndoMove(); options.onUndone?.(); return; }
      if (options.sourceCollectionId && options.sourceCollectionId !== 'unfiled') {
        await options.moveMutation.mutateAsync({
          targetCollectionId: options.sourceCollectionId, itemIds: options.itemIds, sourceCollectionId: options.targetCollectionId, spaceId: options.spaceId,
        });
        options.onUndone?.();
        return;
      }
      if (options.previousCollectionsByItem && options.previousCollectionsByItem.size > 0) {
        if (options.targetCollectionId && options.detachMutation) {
          const itemsNotPreviouslyInTarget = options.itemIds.filter(
            (id) => !(options.previousCollectionsByItem?.get(id) || []).includes(options.targetCollectionId!),
          );
          if (itemsNotPreviouslyInTarget.length > 0) {
            await options.detachMutation.mutateAsync({ collectionId: options.targetCollectionId, itemIds: itemsNotPreviouslyInTarget });
          }
        }
        if (options.assignMutation) {
          const collectionToItems = new Map<string, string[]>();
          for (const [id, prevCols] of options.previousCollectionsByItem.entries()) {
            for (const colId of prevCols) {
              if (!colId || colId === options.targetCollectionId) continue;
              const list = collectionToItems.get(colId) || [];
              list.push(id);
              collectionToItems.set(colId, list);
            }
          }
          await Promise.all(
            Array.from(collectionToItems.entries(), ([colId, ids]) => options.assignMutation!.mutateAsync({ collectionId: colId, itemIds: ids })),
          );
        }
        options.onUndone?.();
        return;
      }
      if (options.targetCollectionId && options.detachMutation) {
        await options.detachMutation.mutateAsync({ collectionId: options.targetCollectionId, itemIds: options.itemIds });
        options.onUndone?.();
        return;
      }
      await options.moveMutation.mutateAsync({
        targetCollectionId: options.sourceCollectionId, itemIds: options.itemIds, sourceCollectionId: options.targetCollectionId, spaceId: options.spaceId,
      });
      options.onUndone?.();
    },
  );
}

interface ToggleStarCommandOptions {
  itemId: string; itemTitle?: string; newStarred: boolean;
  toggleStarMutation: { mutateAsync: (args: { id: string; isStarred: boolean }) => Promise<unknown> };
  onExecuted?: () => void; onUndone?: () => void;
}

export function createToggleStarCommand(options: ToggleStarCommandOptions): LibraryCommand {
  const actionText = options.newStarred ? 'Starred' : 'Unstarred';
  return defineLibraryCommand(
    'star',
    options.itemTitle ? `${actionText} "${options.itemTitle}"` : actionText,
    async () => { await options.toggleStarMutation.mutateAsync({ id: options.itemId, isStarred: options.newStarred }); options.onExecuted?.(); },
    async () => { await options.toggleStarMutation.mutateAsync({ id: options.itemId, isStarred: !options.newStarred }); options.onUndone?.(); },
  );
}

interface UpdateItemMetadataCommandParams {
  itemId: string; description?: string; forwardPatch: Partial<Item>; inversePatch: Partial<Item>;
  applyPatch: (itemId: string, patch: Partial<Item>) => Promise<unknown>;
}

export function createUpdateItemMetadataCommand(params: UpdateItemMetadataCommandParams): LibraryCommand {
  const runForward = async () => { await params.applyPatch(params.itemId, params.forwardPatch); };
  return defineLibraryCommand(
    'meta',
    params.description || 'Updated item metadata',
    runForward,
    async () => { await params.applyPatch(params.itemId, params.inversePatch); },
    runForward,
  );
}

function extractResultItem(res: unknown): Item | undefined {
  if (!isRecord(res)) return undefined;
  if (isRecord(res.item)) return mapBackendItem(res.item);
  if (typeof res.id === 'string') return mapBackendItem(res);
  return undefined;
}

interface ConvertItemTypeCommandParams {
  itemId: string; itemTitle?: string; sourceItem: Partial<Item>; targetType: string; targetTypeLabel?: string; retainUnmappedInExtra?: boolean;
  convertType: (args: { itemId: string; targetType: string; retainUnmappedInExtra?: boolean; silent?: boolean }) => Promise<unknown>;
  applyMetadataPatch?: (itemId: string, patch: Partial<Item>, expectedVersion?: number) => Promise<unknown>;
  onStateSynced?: (updatedItem?: Item) => void;
}

export function createConvertItemTypeCommand(params: ConvertItemTypeCommandParams): LibraryCommand {
  const snapshot = buildPreConversionSnapshot(params.sourceItem);
  const previousItemType = snapshot.itemType || 'journalArticle';
  const targetLabel = params.targetTypeLabel || params.targetType;
  const description = params.itemTitle ? `Converted "${params.itemTitle}" to ${targetLabel}` : `Converted item type to ${targetLabel}`;
  const conversionAddedExtraKeys = new Set<string>();

  const trackConvertedExtraKeys = (convertedItem?: Item) => {
    if (!convertedItem) return;
    const preEf = asRecord(snapshot.extraFields) ?? {};
    const postEf = asRecord(convertedItem.extraFields) ?? {};
    const postMeta = asRecord(convertedItem.metadata) ?? {};
    for (const k of [...Object.keys(postEf), ...Object.keys(postMeta)]) {
      if (k.startsWith('__unmapped_') || !(k in preEf)) conversionAddedExtraKeys.add(k);
    }
  };

  const runForward = async () => {
    const res = await params.convertType({
      itemId: params.itemId, targetType: params.targetType, retainUnmappedInExtra: params.retainUnmappedInExtra ?? true, silent: true,
    });
    const convertedItem = extractResultItem(res);
    trackConvertedExtraKeys(convertedItem);
    params.onStateSynced?.(convertedItem);
  };

  return defineLibraryCommand(
    'convert-type',
    description,
    runForward,
    async () => {
      const res = await params.convertType({ itemId: params.itemId, targetType: previousItemType, retainUnmappedInExtra: true, silent: true });
      let restoredItem = extractResultItem(res);
      trackConvertedExtraKeys(restoredItem);
      if (params.applyMetadataPatch) {
        const { id: _id, ...restoreFields } = snapshot;
        const preEf = { ...(asRecord(snapshot.extraFields) ?? {}) };
        for (const k of conversionAddedExtraKeys) if (!(k in preEf)) preEf[k] = null;
        const restorePatch: Partial<Item> = {
          ...restoreFields,
          extra: typeof snapshot.extra === 'string' ? snapshot.extra : '',
          extraFields: preEf,
          itemType: previousItemType,
        };
        const currentVersion = typeof restoredItem?.version === 'number' ? restoredItem.version : undefined;
        if (currentVersion !== undefined) {
          restorePatch.version = currentVersion;
        }
        const patched = await params.applyMetadataPatch(params.itemId, restorePatch, currentVersion);
        restoredItem = extractResultItem(patched) ?? restoredItem;
      }
      params.onStateSynced?.(restoredItem);
    },
    runForward,
  );
}

interface MergeDuplicatesCommandParams {
  primaryItem: Item; duplicateIdsToDelete: string[]; groupKey?: string;
  mergedFields?: Record<string, unknown>; items?: readonly Item[]; fieldOverrides?: Record<string, unknown>;
  mergeMutation: { mutateAsync: (args: { primaryItemId: string; duplicateItemIds: string[]; overrides?: Record<string, unknown> }) => Promise<unknown> };
  restoreMutation?: { mutateAsync: (itemIds: string[]) => Promise<unknown> };
  updateItemMutation?: { mutateAsync: (args: { itemId: string; data: Partial<Item>; silent?: boolean }) => Promise<unknown> };
  onExecuted?: () => void; onUndone?: () => void;
}

export function createMergeDuplicatesCommand(params: MergeDuplicatesCommandParams): LibraryCommand {
  const { primaryItem: p } = params;
  const preMergeSnapshot: Partial<Item> = {
    ...buildPreConversionSnapshot(p),
    ...(p.venue !== undefined ? { venue: p.venue } : {}),
    ...(p.openAccessPdfUrl !== undefined ? { openAccessPdfUrl: p.openAccessPdfUrl } : {}),
    ...(Array.isArray(p.collectionIds) ? { collectionIds: [...p.collectionIds] } : {}),
    ...(Array.isArray(p.tags) ? { tags: [...p.tags] } : {}),
  };
  const count = params.duplicateIdsToDelete.length;
  return defineLibraryCommand(
    'merge',
    count === 1 ? `Merged 1 duplicate into "${p.title || 'master record'}"` : `Merged ${count} duplicates into "${p.title || 'master record'}"`,
    async () => {
      const effectiveOverrides =
        params.items && params.items.length > 0
          ? extractExplicitUserMergeOverrides(params.items, p.id, params.fieldOverrides ?? params.mergedFields ?? {})
          : params.mergedFields;
      await params.mergeMutation.mutateAsync({
        primaryItemId: p.id,
        duplicateItemIds: params.duplicateIdsToDelete,
        overrides: effectiveOverrides && Object.keys(effectiveOverrides).length > 0 ? effectiveOverrides : undefined,
      });
      if (params.groupKey) invokeDraftCacheClear(params.groupKey);
      params.onExecuted?.();
    },
    async () => {
      await Promise.all([
        params.duplicateIdsToDelete.length > 0 && params.restoreMutation
          ? params.restoreMutation.mutateAsync(params.duplicateIdsToDelete)
          : Promise.resolve(),
        params.updateItemMutation
          ? params.updateItemMutation.mutateAsync({ itemId: p.id, data: preMergeSnapshot, silent: true })
          : Promise.resolve(),
      ]);
      params.onUndone?.();
    },
  );
}

interface BatchDetachCommandOptions {
  collectionId: string; collectionName?: string; itemIds: string[];
  detachMutation: { mutateAsync: (args: { collectionId: string; itemIds: string[] }) => Promise<unknown> };
  assignMutation: { mutateAsync: (args: { collectionId: string; itemIds: string[] }) => Promise<unknown> };
  onExecuted?: () => void; onUndone?: () => void;
}

export function createBatchDetachCommand(options: BatchDetachCommandOptions): LibraryCommand {
  const count = options.itemIds.length;
  const colLabel = options.collectionName ? `"${options.collectionName}"` : 'collection';
  return defineLibraryCommand(
    'detach',
    count === 1 ? `Removed 1 item from ${colLabel}` : `Removed ${count} items from ${colLabel}`,
    async () => {
      await options.detachMutation.mutateAsync({ collectionId: options.collectionId, itemIds: options.itemIds });
      options.onExecuted?.();
    },
    async () => {
      await options.assignMutation.mutateAsync({ collectionId: options.collectionId, itemIds: options.itemIds });
      options.onUndone?.();
    },
  );
}

interface BatchAssignCommandOptions {
  collectionId: string; collectionName?: string; itemIds: string[]; alreadyAssignedItemIds?: Set<string>;
  assignMutation: { mutateAsync: (args: { collectionId: string; itemIds: string[] }) => Promise<unknown> };
  detachMutation: { mutateAsync: (args: { collectionId: string; itemIds: string[] }) => Promise<unknown> };
  onExecuted?: () => void; onUndone?: () => void;
}

export function createBatchAssignCommand(options: BatchAssignCommandOptions): LibraryCommand {
  const count = options.itemIds.length;
  const colLabel = options.collectionName ? `"${options.collectionName}"` : 'collection';
  const idsToDetachOnUndo = options.alreadyAssignedItemIds
    ? options.itemIds.filter((id) => !options.alreadyAssignedItemIds!.has(id))
    : options.itemIds;
  return defineLibraryCommand(
    'assign',
    count === 1 ? `Added 1 item to ${colLabel}` : `Added ${count} items to ${colLabel}`,
    async () => {
      await options.assignMutation.mutateAsync({ collectionId: options.collectionId, itemIds: options.itemIds });
      options.onExecuted?.();
    },
    async () => {
      if (idsToDetachOnUndo.length > 0) {
        await options.detachMutation.mutateAsync({ collectionId: options.collectionId, itemIds: idsToDetachOnUndo });
      }
      options.onUndone?.();
    },
  );
}

interface BatchTagToggleItemSnapshot { itemId: string; previousTags: string[]; nextTags: string[]; }
interface BatchTagToggleCommandOptions {
  tagName: string; action: 'add' | 'remove'; snapshots: BatchTagToggleItemSnapshot[];
  updateItemMutation: { mutateAsync: (args: { itemId: string; data: { tags: string[] }; silent?: boolean }) => Promise<unknown> };
  onExecuted?: () => void; onUndone?: () => void;
}

export function createBatchTagToggleCommand(options: BatchTagToggleCommandOptions): LibraryCommand {
  return defineLibraryCommand(
    'tag-toggle',
    options.action === 'remove' ? `Removed tag "${options.tagName}"` : `Applied tag "${options.tagName}"`,
    async () => {
      for (let i = 0; i < options.snapshots.length; i += 6) {
        const batch = options.snapshots.slice(i, i + 6);
        await Promise.all(
          batch.map((snap) => options.updateItemMutation.mutateAsync({ itemId: snap.itemId, data: { tags: snap.nextTags }, silent: true })),
        );
      }
      options.onExecuted?.();
    },
    async () => {
      for (let i = 0; i < options.snapshots.length; i += 6) {
        const batch = options.snapshots.slice(i, i + 6);
        await Promise.all(
          batch.map((snap) => options.updateItemMutation.mutateAsync({ itemId: snap.itemId, data: { tags: snap.previousTags }, silent: true })),
        );
      }
      options.onUndone?.();
    },
  );
}

interface AddNoteCommandOptions {
  itemId?: string | null; contentMd: string; title?: string;
  createNote: (dto: { itemId?: string | null; contentMd: string; title?: string }) => Promise<{ id?: string; version?: number } | null | undefined>;
  deleteNote: (id: string, version?: number) => Promise<unknown>;
  onExecuted?: (createdNoteId?: string) => void; onUndone?: () => void;
}

export function createAddNoteCommand(options: AddNoteCommandOptions): LibraryCommand {
  let activeNoteId: string | undefined;
  let activeNoteVersion: number | undefined;
  return defineLibraryCommand(
    'note-add',
    'Added note',
    async () => {
      const created = await options.createNote({ itemId: options.itemId, contentMd: options.contentMd, title: options.title });
      if (created?.id) {
        if (activeNoteId && activeNoteId !== created.id) {
          registerRecreatedNoteIdRemap(activeNoteId, created.id, created.version);
        }
        activeNoteId = created.id;
        activeNoteVersion = created.version;
        if (typeof activeNoteVersion === 'number') {
          noteVersionRemapRegistry.set(activeNoteId, activeNoteVersion);
        }
      } else {
        activeNoteId = created?.id;
        activeNoteVersion = created?.version;
      }
      options.onExecuted?.(activeNoteId);
    },
    async () => {
      if (activeNoteId) {
        const targetId = resolveRemappedNoteId(activeNoteId);
        const effectiveVersion = noteVersionRemapRegistry.get(targetId) ?? activeNoteVersion;
        await options.deleteNote(targetId, effectiveVersion);
        options.onUndone?.();
      }
    },
  );
}


function resolveRemappedNoteId(noteId: string): string {
  let current = noteId;
  const visited = new Set<string>();
  while (noteIdRemapRegistry.has(current) && !visited.has(current)) {
    visited.add(current);
    current = noteIdRemapRegistry.get(current)!;
  }
  return current;
}

function registerRecreatedNoteIdRemap(oldNoteId: string, newNoteId: string, newVersion?: number): void {
  if (!oldNoteId || !newNoteId || oldNoteId === newNoteId) return;
  noteIdRemapRegistry.set(oldNoteId, newNoteId);
  if (typeof newVersion === 'number') noteVersionRemapRegistry.set(newNoteId, newVersion);
}

interface UpdateNoteCommandOptions {
  noteId: string; initialVersion?: number; previousContentMd: string; nextContentMd: string;
  updateNote: (id: string, version: number, dto: { contentMd: string }) => Promise<{ version?: number } | null | undefined>;
  onExecuted?: () => void; onUndone?: () => void;
}

export function createUpdateNoteCommand(options: UpdateNoteCommandOptions): LibraryCommand {
  let currentVersion = options.initialVersion || 1;
  return defineLibraryCommand(
    `note-update-${options.noteId}`,
    'Updated note',
    async () => {
      const targetId = resolveRemappedNoteId(options.noteId);
      const effectiveVersion = noteVersionRemapRegistry.get(targetId) ?? currentVersion;
      const updated = await options.updateNote(targetId, effectiveVersion, { contentMd: options.nextContentMd });
      currentVersion = typeof updated?.version === 'number' ? updated.version : effectiveVersion + 1;
      noteVersionRemapRegistry.set(targetId, currentVersion);
      options.onExecuted?.();
    },
    async () => {
      const targetId = resolveRemappedNoteId(options.noteId);
      const effectiveVersion = noteVersionRemapRegistry.get(targetId) ?? currentVersion;
      const reverted = await options.updateNote(targetId, effectiveVersion, { contentMd: options.previousContentMd });
      currentVersion = typeof reverted?.version === 'number' ? reverted.version : effectiveVersion + 1;
      noteVersionRemapRegistry.set(targetId, currentVersion);
      options.onUndone?.();
    },
  );
}

interface DeleteNoteCommandOptions {
  noteId: string; version?: number; itemId?: string | null; contentMd: string;
  contentJson?: Record<string, unknown> | null; title?: string; tags?: string[];
  deleteNote: (id: string, version?: number) => Promise<unknown>;
  createNote: (dto: { itemId?: string | null; contentMd: string; contentJson?: Record<string, unknown> | null; title?: string; tags?: string[] }) => Promise<{ id?: string; version?: number } | null | undefined>;
  onExecuted?: () => void; onUndone?: (recreatedNoteId?: string) => void;
}

export function createDeleteNoteCommand(options: DeleteNoteCommandOptions): LibraryCommand {
  let currentNoteId = options.noteId;
  let currentVersion = options.version;
  return defineLibraryCommand(
    `note-delete-${options.noteId}`,
    'Deleted note',
    async () => {
      const targetId = resolveRemappedNoteId(currentNoteId);
      const effectiveVersion = noteVersionRemapRegistry.get(targetId) ?? currentVersion;
      await options.deleteNote(targetId, effectiveVersion);
      options.onExecuted?.();
    },
    async () => {
      const previousNoteId = resolveRemappedNoteId(currentNoteId);
      const recreated = await options.createNote({
        itemId: options.itemId,
        contentMd: options.contentMd,
        ...(options.contentJson !== undefined ? { contentJson: options.contentJson } : {}),
        title: options.title,
        ...(options.tags !== undefined ? { tags: options.tags } : {}),
      });
      if (recreated?.id) {
        registerRecreatedNoteIdRemap(previousNoteId, recreated.id, recreated.version);
        registerRecreatedNoteIdRemap(options.noteId, recreated.id, recreated.version);
        currentNoteId = recreated.id;
        currentVersion = recreated.version;
      }
      options.onUndone?.(recreated?.id);
    },
  );
}

