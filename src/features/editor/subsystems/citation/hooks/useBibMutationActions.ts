/**
 * useBibMutationActions.ts
 *
 * Deep `.bib` Mutation & Collaboration-Safe Reconciliation Hook for Citation Modal.
 *
 * Enforces two critical P0 invariants:
 * 1. Never synthesizes `existingText = ''` when `lruDocumentCache.get(targetDocId)` misses!
 *    On cache miss, invalidates `pageKeys.detail(targetDocId)` / `['page-document', targetDocId]`
 *    and fetches authoritative server `.bib` via `pagesService.docs.getById(targetDocId)` so
 *    existing entries are NEVER overwritten with a 1-entry stub.
 * 2. When `references.bib` has a live Yjs realtime session (`sessionCoordinator.isRealtimeConnected`),
 *    relies on backend `manuscript.document.mutated` -> `YJS_SYNC_UPDATE` CRDT diff without
 *    calling `engine.setContent(...)` (preventing double-splicing or Y.Text clobbering).
 */

import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { Item } from '@/features/library/types/core.types';
import {
  invalidateFileTreeQueries,
  pageKeys,
} from '@/features/editor/core/queries/document.queries';
import {
  appendBibEntryToSource,
  type BibEntry,
} from '@/features/editor/domain/latex/bib-parser';
import { latexSymbolsIndex } from '@/features/editor/domain/latex/latex-symbols-index';
import { extractDocumentContentString } from '@/features/editor/domain/types/core.types';
import { pagesService, type BibMutationResponse } from '@/features/editor/sdk/pages.service';
import {
  documentFacade,
  editorCommandBus,
  getEditorEngineForFile,
  lruDocumentCache,
  sessionCoordinator,
  useSettingsStore,
  workspaceCoordinator,
} from '@/features/editor/core';
import { formatBibEntryToBibtex, formatItemToBibtex } from '../model/formatter';
import { mapServerBibDtos, mergeUniqueBibEntries } from '../model/citation-specs';

export function resolvePreferredBibFile(explicitBibFile?: string): string {
  const cleanExplicit = explicitBibFile?.trim();
  if (cleanExplicit && cleanExplicit !== 'auto') return cleanExplicit;
  const storeBib = useSettingsStore.getState().mainBibFile?.trim();
  if (storeBib && storeBib !== 'auto') return storeBib;
  return 'references.bib';
}

const BIB_ENTRY_KEY_RE = /@[a-zA-Z]+\s*[{(]\s*([^,\s})]+)\s*,/g;

function extractBibEntryKeys(bibText: string): Set<string> {
  const keys = new Set<string>();
  BIB_ENTRY_KEY_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = BIB_ENTRY_KEY_RE.exec(bibText)) !== null) {
    if (match[1]) keys.add(match[1].toLowerCase());
  }
  return keys;
}

function appendMissingEntriesToBibBuffer(
  existingText: string,
  entriesToSync: readonly BibEntry[],
  libraryItems: readonly Item[],
): string {
  const libraryByKey = new Map<string, Item>();
  for (const it of libraryItems) {
    const lookupKey = (it.citationKey || it.id)?.toLowerCase();
    if (lookupKey && !libraryByKey.has(lookupKey)) {
      libraryByKey.set(lookupKey, it);
    }
  }

  const existingKeys = extractBibEntryKeys(existingText);
  let current = existingText;
  for (const item of entriesToSync) {
    const lowerKey = item.key?.toLowerCase();
    if (!lowerKey || existingKeys.has(lowerKey)) continue;
    const matchedLib = libraryByKey.get(lowerKey);
    const snippet = matchedLib
      ? formatItemToBibtex(matchedLib)
      : formatBibEntryToBibtex(item);
    if (snippet) {
      current = appendBibEntryToSource(current, snippet);
      existingKeys.add(lowerKey);
    }
  }
  return current;
}

export interface ProjectFileStub {
  readonly id: string;
  readonly title?: string;
  readonly name?: string;
  readonly content?: unknown;
}

export interface UseBibMutationActionsParams {
  readonly effectiveProjectId: string;
  readonly rootId: string | null;
  readonly targetBibFile?: string;
  readonly libraryItems: readonly Item[];
  readonly projectFiles: readonly ProjectFileStub[];
  readonly search: string;
  readonly onOpenChange: (open: boolean) => void;
  readonly onResolvedEntry: (entry: BibEntry) => void;
}

export function useBibMutationActions({
  effectiveProjectId,
  rootId,
  targetBibFile,
  libraryItems,
  projectFiles,
  search,
  onOpenChange,
  onResolvedEntry,
}: UseBibMutationActionsParams) {
  const queryClient = useQueryClient();
  const [isResolving, setIsResolving] = useState(false);
  const [isAddingToBib, setIsAddingToBib] = useState(false);
  const [isSyncingCollection, setIsSyncingCollection] = useState(false);

  const reconcileServerBibMutation = useCallback(
    (res: BibMutationResponse, preferredBib: string, sourceEntries?: BibEntry[]): BibEntry[] => {
      const mapped = mapServerBibDtos(res.entries || []);
      const entriesToSync = sourceEntries && sourceEntries.length > 0 ? sourceEntries : mapped;
      const resolvedPath = res.filePath || preferredBib;
      const cachedByPath = lruDocumentCache.findByPath(resolvedPath);
      const targetDocId = res.docId || cachedByPath?.fileId;

      if (targetDocId) {
        sessionCoordinator.cancelPendingAutoSave(targetDocId);
        const isRealtime = sessionCoordinator.isRealtimeConnected(targetDocId);

        if (!isRealtime) {
          const mountedEngine = getEditorEngineForFile(targetDocId);
          const cachedModel = lruDocumentCache.getModel(targetDocId);

          if (mountedEngine) {
            const liveBuffer = mountedEngine.getContent();
            if (liveBuffer.length > 0 || cachedModel?.isAuthoritative === true) {
              const updated = appendMissingEntriesToBibBuffer(
                liveBuffer,
                entriesToSync,
                libraryItems,
              );
              if (updated !== liveBuffer) {
                lruDocumentCache.updateContent(targetDocId, updated, false);
                lruDocumentCache.markClean(targetDocId);
                mountedEngine.setContent(updated);
              }
              latexSymbolsIndex.indexFile(targetDocId, resolvedPath, updated);
            } else {
              void pagesService.docs
                .getById(targetDocId)
                .then((freshDoc) => {
                  const authoritative = extractDocumentContentString(freshDoc?.content);
                  if (authoritative) {
                    sessionCoordinator.applyServerDocSnapshot({
                      docId: targetDocId,
                      content: authoritative,
                      rev: freshDoc?.rev,
                      evictYjs: false,
                    });
                    latexSymbolsIndex.indexFile(targetDocId, resolvedPath, authoritative);
                  }
                })
                .catch(() => null);
            }
          } else if (cachedModel && cachedModel.isAuthoritative !== false) {
            const updated = appendMissingEntriesToBibBuffer(
              cachedModel.content,
              entriesToSync,
              libraryItems,
            );
            lruDocumentCache.updateContent(targetDocId, updated, false);
            lruDocumentCache.markClean(targetDocId);
            latexSymbolsIndex.indexFile(targetDocId, resolvedPath, updated);
          } else {
            // Cache miss or non-authoritative stub: NEVER synthesize existingText = ''!
            if (cachedModel && !lruDocumentCache.isDirty(targetDocId)) {
              lruDocumentCache.evictModel(targetDocId);
            }
            void pagesService.docs
              .getById(targetDocId)
              .then((freshDoc) => {
                const authoritative = extractDocumentContentString(freshDoc?.content);
                if (authoritative && !lruDocumentCache.isDirty(targetDocId)) {
                  lruDocumentCache.registerModel(targetDocId, {
                    content: authoritative,
                    filePath: resolvedPath,
                    projectId: effectiveProjectId || rootId || targetDocId,
                    ...(typeof freshDoc?.rev === 'number' ? { serverRev: freshDoc.rev } : {}),
                    isAuthoritative: true,
                  });
                  latexSymbolsIndex.indexFile(targetDocId, resolvedPath, authoritative);
                }
              })
              .catch(() => null);
          }
        }

        void queryClient.invalidateQueries({ queryKey: pageKeys.detail(targetDocId) });
        void queryClient.invalidateQueries({ queryKey: ['page-document', targetDocId] });
      }

      if (effectiveProjectId || rootId) {
        latexSymbolsIndex.refreshFromServer(effectiveProjectId || rootId || '', 50);
      }

      for (const scopeKey of [effectiveProjectId, rootId]) {
        if (scopeKey) documentFacade.clearProjectCache(scopeKey);
      }
      invalidateFileTreeQueries(queryClient, {
        parentPageId: rootId || undefined,
        pageId: rootId || undefined,
      });
      void queryClient.invalidateQueries({ queryKey: pageKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['editor-storage-files'] });
      void queryClient.invalidateQueries({
        queryKey: ['project-citation-validation', effectiveProjectId],
      });
      void queryClient.invalidateQueries({ queryKey: ['project-citations', effectiveProjectId] });
      editorCommandBus.dispatch({ type: 'filetree:updated' });
      return mapped;
    },
    [effectiveProjectId, libraryItems, queryClient, rootId],
  );

  const ensureBibtexInProject = useCallback(
    async (entry: BibEntry) => {
      if (!effectiveProjectId) return;

      const preferredBib = resolvePreferredBibFile(targetBibFile);
      const matchedLibItem = libraryItems.find(
        (it) => (it.citationKey || it.id)?.toLowerCase() === entry.key.toLowerCase(),
      );
      const bibCode = matchedLibItem
        ? formatItemToBibtex(matchedLibItem)
        : formatBibEntryToBibtex(entry);

      const getBibFileName = (f: ProjectFileStub) =>
        f.title || (typeof f.name === 'string' ? f.name : '') || '';
      const existingBibFile =
        projectFiles.find((f) => getBibFileName(f).toLowerCase() === preferredBib.toLowerCase()) ||
        projectFiles.find((f) => getBibFileName(f).toLowerCase().endsWith('.bib'));

      try {
        const res = await pagesService.citations.upsertEntries(effectiveProjectId, {
          entries: [matchedLibItem ?? entry],
          targetBibFile: preferredBib,
          ...(rootId ? { pageId: rootId } : {}),
        });
        reconcileServerBibMutation(res, preferredBib, [entry]);
        if (res.entries.length > 0) {
          toast.success(`Synced @${entry.key} to ${res.filePath || preferredBib}`, {
            id: `sync-bib-${entry.key}`,
          });
        }
      } catch (_upsertErr) {
        if (existingBibFile && bibCode) {
          if (sessionCoordinator.isRealtimeConnected(existingBibFile.id)) return;
          const cached = lruDocumentCache.getModel(existingBibFile.id);
          let existingText =
            cached && cached.isAuthoritative !== false
              ? cached.content
              : extractDocumentContentString(existingBibFile.content) || undefined;

          if (existingText === undefined) {
            try {
              const fetched = await pagesService.docs.getById(existingBibFile.id);
              existingText = extractDocumentContentString(fetched?.content);
            } catch (_fetchErr) {
              return;
            }
          }

          if (!existingText.includes(`{${entry.key},`)) {
            const nextContent = appendBibEntryToSource(existingText, bibCode);
            lruDocumentCache.updateContent(existingBibFile.id, nextContent, true);
            sessionCoordinator.notifyContentChange(existingBibFile.id, nextContent);
            latexSymbolsIndex.indexFile(
              existingBibFile.id,
              getBibFileName(existingBibFile) || preferredBib,
              nextContent,
            );
            toast.success(
              `Synced @${entry.key} to ${getBibFileName(existingBibFile) || preferredBib}`,
              { id: `sync-bib-${entry.key}` },
            );
          }
        } else if (!existingBibFile && bibCode) {
          try {
            const created = await workspaceCoordinator.createFile({
              name: preferredBib,
              content: `${bibCode}\n`,
              openAfterCreate: false,
            });
            if (created?.id) {
              latexSymbolsIndex.indexFile(created.id, preferredBib, `${bibCode}\n`);
            }
            toast.success(`Synced @${entry.key} to ${preferredBib}`, {
              id: `sync-bib-${entry.key}`,
            });
          } catch (createErr: unknown) {
            toast.error(
              createErr instanceof Error ? createErr.message : `Failed to create ${preferredBib}`,
            );
          }
        }
      }
    },
    [
      effectiveProjectId,
      libraryItems,
      projectFiles,
      reconcileServerBibMutation,
      rootId,
      targetBibFile,
    ],
  );

  const commitAddEntriesToBib = useCallback(
    async (entriesToAdd: BibEntry[]) => {
      if (entriesToAdd.length === 0 || isAddingToBib || !effectiveProjectId) return;
      const preferredBib = resolvePreferredBibFile(targetBibFile);
      setIsAddingToBib(true);
      try {
        const payloadEntries = entriesToAdd.map((entry) => ({
          key: entry.key,
          entryType: entry.type || 'article',
          title: entry.title,
          authors: entry.authors,
          year: entry.year,
          journal: entry.journal,
          booktitle: entry.booktitle,
          publisher: entry.publisher,
          doi: entry.doi,
          url: entry.url,
          abstract: entry.abstract,
        }));

        const res = await pagesService.citations.upsertEntries(effectiveProjectId, {
          entries: payloadEntries,
          targetBibFile: preferredBib,
          ...(rootId ? { pageId: rootId } : {}),
        });

        reconcileServerBibMutation(res, preferredBib, entriesToAdd);
        const count = res.entries.length;
        toast.success(count === 1 ? 'Added 1 reference' : `Added ${count} references`);
        onOpenChange(false);
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : 'Failed to add references to .bib');
      } finally {
        setIsAddingToBib(false);
      }
    },
    [effectiveProjectId, isAddingToBib, onOpenChange, reconcileServerBibMutation, rootId, targetBibFile],
  );

  const handleResolveIdentifier = useCallback(async () => {
    const trimmed = search.trim();
    if (!effectiveProjectId || !trimmed || isResolving) return;
    const preferredBib = resolvePreferredBibFile(targetBibFile);

    setIsResolving(true);
    try {
      const res = await pagesService.citations.resolve(
        effectiveProjectId,
        trimmed,
        preferredBib,
        rootId || undefined,
      );
      const mapped = reconcileServerBibMutation(res, preferredBib);
      const newEntry = mapped[0];
      if (newEntry?.key) {
        onResolvedEntry(newEntry);
      } else {
        toast.error('Identifier could not be resolved');
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to resolve academic identifier');
    } finally {
      setIsResolving(false);
    }
  }, [effectiveProjectId, isResolving, onResolvedEntry, reconcileServerBibMutation, rootId, search, targetBibFile]);

  const handleSyncCollection = useCallback(
    async (collectionId: string) => {
      if (!collectionId || !effectiveProjectId || isSyncingCollection) return;
      const preferredBib = resolvePreferredBibFile(targetBibFile);
      setIsSyncingCollection(true);
      try {
        const res = await pagesService.citations.syncLibrary(effectiveProjectId, {
          collectionId,
          targetBibFile: preferredBib,
          ...(rootId ? { pageId: rootId } : {}),
        });
        reconcileServerBibMutation(res, preferredBib);
        const count = res.entries.length;
        const refLabel = count === 1 ? '1 reference' : `${count} references`;
        if (res.conflicts && res.conflicts.length > 0) {
          const conflictCount = res.conflicts.length;
          const conflictSummary =
            conflictCount === 1
              ? '1 existing cite key overwritten'
              : `${conflictCount} existing cite keys overwritten`;
          toast.warning(
            `Synced ${refLabel} (${conflictSummary}: ${res.conflicts.slice(0, 3).join(', ')})`,
          );
        } else {
          toast.success(`Synced ${refLabel}`);
        }
        onOpenChange(false);
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : 'Failed to sync collection');
      } finally {
        setIsSyncingCollection(false);
      }
    },
    [
      effectiveProjectId,
      isSyncingCollection,
      onOpenChange,
      reconcileServerBibMutation,
      rootId,
      targetBibFile,
    ],
  );

  return {
    isResolving,
    isAddingToBib,
    isSyncingCollection,
    ensureBibtexInProject,
    commitAddEntriesToBib,
    handleResolveIdentifier,
    handleSyncCollection,
    mergeUniqueBibEntries,
  };
}
