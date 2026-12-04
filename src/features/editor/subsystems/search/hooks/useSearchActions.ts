'use client';

/**
 * useProjectSearchActions.ts
 *
 * Dedicated custom hook for project search actions: replace across active file or whole project.
 * Adheres to architectural constraint: Toasts strictly managed in hooks.
 */

import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { filesQuery, pageKeys } from '@/features/editor/core/queries/document.queries';
import { pagesService } from '@/features/editor/sdk/pages.service';
import {
  getEditorEngineForFile,
  sessionCoordinator,
  lruDocumentCache,
} from '@/features/editor/core';
import { resolveCurrentSessionCapability } from '@/features/editor/core/store/editor.store';
import { isEffectiveSessionReadOnly } from '@/features/editor/domain/permissions/editing-capability.policy';
import { navigationCoordinator } from '@/features/editor/subsystems/navigation';
import { replaceSingleMatchAtLineOffset } from '@/features/editor/domain/search/matched-hit-snippet';
import { extractDocumentContentString } from '@/features/editor/domain/types/core.types';
import type { IEditorEngine } from '@/features/editor/domain/types/ports/editor-engine.port';

const MAX_USER_REGEX_LENGTH = 500;
/** Heuristic guard against catastrophic-backtracking nested quantifiers (e.g. `(a+)+`). */
const NESTED_QUANTIFIER_RE = /\([^)]*[+*][^)]*\)[+*?{]/;

export function buildSearchRegex(
  query: string,
  options: { useRegex: boolean; wholeWord: boolean; caseSensitive: boolean },
): RegExp | null {
  if (options.useRegex && (query.length > MAX_USER_REGEX_LENGTH || NESTED_QUANTIFIER_RE.test(query))) {
    return null;
  }
  let pattern = query;
  if (!options.useRegex) {
    pattern = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  if (options.wholeWord) {
    const startsWithWord = options.useRegex
      ? !pattern.startsWith('\\') && /^[a-zA-Z0-9_]/.test(pattern)
      : /^[a-zA-Z0-9_]/.test(query);
    const endsWithWord = options.useRegex
      ? /[a-zA-Z0-9_]$/.test(pattern)
      : /[a-zA-Z0-9_]$/.test(query);
    const prefix = startsWithWord ? '\\b' : '(?<![a-zA-Z0-9_])';
    const suffix = endsWithWord ? '\\b' : '(?![a-zA-Z0-9_])';
    pattern = `${prefix}${pattern}${suffix}`;
  }
  const flags = options.caseSensitive ? 'g' : 'gi';

  try {
    return new RegExp(pattern, flags);
  } catch (_err) {
    // Invalid user-entered regular expression
    return null;
  }
}

function applySearchReplace(
  content: string,
  re: RegExp,
  replaceText: string,
  useRegex: boolean,
): string {
  return useRegex ? content.replace(re, replaceText) : content.replace(re, () => replaceText);
}

interface UseSearchActionsParams {
  engine: IEditorEngine | null;
  effectiveQuery: string;
  replaceText: string;
  useRegex: boolean;
  wholeWord: boolean;
  caseSensitive: boolean;
  rootProjectId?: string;
  rootPageId: string;
  activeFileId: string | null;
}

export function useSearchActions({
  engine,
  effectiveQuery,
  replaceText,
  useRegex,
  wholeWord,
  caseSensitive,
  rootProjectId,
  rootPageId,
  activeFileId,
}: UseSearchActionsParams) {
  const queryClient = useQueryClient();
  const [isReplacingAll, setIsReplacingAll] = useState(false);

  const syncAndInvalidateSearch = useCallback(() => {
    void (async () => {
      if (rootProjectId || rootPageId) {
        await sessionCoordinator
          .syncBeforeServerRead(rootProjectId || rootPageId)
          .catch(() => null);
      }
      await queryClient.invalidateQueries({
        queryKey: ['project-document-search'],
      });
    })();
  }, [queryClient, rootPageId, rootProjectId]);

  const handleReplaceAllCurrentFile = useCallback(() => {
    if (isEffectiveSessionReadOnly(resolveCurrentSessionCapability()) || engine?.isReadOnly?.()) {
      toast.warning('Document is read-only', { id: 'search-replace-status' });
      return;
    }
    if (!effectiveQuery) return;
    if (!engine) {
      toast.info('Open a document in the editor to replace matches', {
        id: 'search-replace-status',
      });
      return;
    }
    const re = buildSearchRegex(effectiveQuery, { useRegex, wholeWord, caseSensitive });
    if (!re) {
      toast.error('Invalid regular expression', { id: 'search-replace-status' });
      return;
    }

    const content = engine.getContent();
    const matches = content.match(re);
    const matchCount = matches ? matches.length : 0;
    if (matchCount === 0) {
      toast.info('No matches found in active file', { id: 'search-replace-status' });
      return;
    }

    const replaced = applySearchReplace(content, re, replaceText, useRegex);
    if (replaced !== content) {
      engine.setContent(replaced);
      engine.focus();
      syncAndInvalidateSearch();
    }
  }, [
    engine,
    effectiveQuery,
    useRegex,
    wholeWord,
    caseSensitive,
    replaceText,
    syncAndInvalidateSearch,
  ]);

  const handleReplaceAllEverywhere = useCallback(async () => {
    if (isEffectiveSessionReadOnly(resolveCurrentSessionCapability())) {
      toast.warning('Document is read-only', { id: 'search-replace-status' });
      return;
    }
    if (!effectiveQuery || (!rootProjectId && !rootPageId)) return;
    setIsReplacingAll(true);
    try {
      // Flush client & server dirty state before batch-replacing on server
      await sessionCoordinator.syncBeforeServerRead(rootProjectId || rootPageId);

      const res = await pagesService.search.batchReplace(
        rootProjectId || '',
        effectiveQuery,
        replaceText,
        {
          caseSensitive,
          wholeWord,
          useRegex,
          ...(rootPageId ? { pageId: rootPageId } : {}),
        },
      );
      const occCount = res.totalOccurrencesReplaced;
      const fileCount = res.totalFilesAffected;
      const occLabel = occCount === 1 ? '1 occurrence' : `${occCount} occurrences`;
      const fileLabel = fileCount === 1 ? '1 file' : `${fileCount} files`;
      toast.success(`Replaced ${occLabel} across ${fileLabel}`, {
        id: 'search-replace-status',
      });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['project-document-search'],
        }),
        queryClient.invalidateQueries({
          queryKey: filesQuery(rootPageId).queryKey,
        }),
        ...res.affectedFileIds.map((affectedId) =>
          queryClient.invalidateQueries({
            queryKey: pageKeys.detail(affectedId),
          }),
        ),
      ]);

      // 2. Evict stale non-mounted models and refresh mounted non-realtime engines from server in parallel
      await Promise.all(
        res.affectedFileIds.map(async (affectedId) => {
          const mountedEngine = getEditorEngineForFile(affectedId);
          if (!mountedEngine) {
            lruDocumentCache.evictModel(affectedId);
            return;
          }
          if (!sessionCoordinator.isRealtimeConnected(affectedId)) {
            const re = buildSearchRegex(effectiveQuery, { useRegex, wholeWord, caseSensitive });
            if (re) {
              const currentText = mountedEngine.getContent();
              const nextText = applySearchReplace(currentText, re, replaceText, useRegex);
              if (nextText !== currentText) {
                sessionCoordinator.applyServerDocSnapshot({
                  docId: affectedId,
                  content: nextText,
                  evictYjs: false,
                });
                return;
              }
            }
            let freshPage: Awaited<ReturnType<typeof pagesService.docs.getById>> | null = null;
            try {
              freshPage = await pagesService.docs.getById(affectedId);
            } catch (_err) {
              // Yjs or next query refetch will reconcile if server fetch fails
            }
            if (freshPage !== null) {
              const freshText = extractDocumentContentString(freshPage.content);
              sessionCoordinator.applyServerDocSnapshot({
                docId: affectedId,
                content: freshText,
                rev: freshPage.rev,
                evictYjs: false,
              });
            }
          }
        }),
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error && err.message ? err.message : 'Failed to replace across project', {
        id: 'search-replace-status',
      });
    } finally {
      setIsReplacingAll(false);
    }
  }, [
    effectiveQuery,
    rootProjectId,
    replaceText,
    caseSensitive,
    wholeWord,
    useRegex,
    queryClient,
    rootPageId,
  ]);

  const handleReplaceSingleMatch = useCallback(
    (
      fileId: string,
      line: number,
      matchStart: number,
      matchEnd: number,
      fileName?: string,
    ) => {
      if (isEffectiveSessionReadOnly(resolveCurrentSessionCapability())) {
        toast.warning('Document is read-only', { id: 'search-replace-status' });
        return;
      }
      if (!effectiveQuery) return;
      const checkRe = buildSearchRegex(effectiveQuery, {
        useRegex,
        wholeWord: false,
        caseSensitive,
      });
      if (!checkRe) {
        toast.error('Invalid regular expression', { id: 'search-replace-status' });
        return;
      }

      const replaceInText = (
        rawContent: string,
      ): { nextContent: string; replacement: string } | null =>
        replaceSingleMatchAtLineOffset({
          rawContent,
          line,
          matchStart,
          matchEnd,
          checkRe,
          replaceText,
          useRegex,
        });

      const targetEngine =
        (fileId === activeFileId ? engine : null) ?? getEditorEngineForFile(fileId);
      if (targetEngine?.isReadOnly?.()) {
        toast.warning('Document is read-only', { id: 'search-replace-status' });
        return;
      }
      if (!targetEngine) {
        void (async () => {
          let sourceContent = lruDocumentCache.get(fileId)?.content;
          if (sourceContent === undefined) {
            try {
              const fetchedDoc = await pagesService.docs.getById(fileId);
              sourceContent = extractDocumentContentString(fetchedDoc?.content);
            } catch (err: unknown) {
              toast.error(
                err instanceof Error && err.message
                  ? err.message
                  : 'Could not load document to replace match',
                { id: 'search-replace-status' },
              );
              return;
            }
          }

          const applied = replaceInText(sourceContent ?? '');
          if (!applied) {
            toast.info('Search results are out of date — refreshing matches', {
              id: 'search-replace-status',
            });
            syncAndInvalidateSearch();
            return;
          }

          lruDocumentCache.updateContent(fileId, applied.nextContent, true);
          navigationCoordinator.openDocument({
            fileId,
            title: fileName || fileId,
            path: fileName,
            content: applied.nextContent,
            line,
            column: matchStart,
            length: applied.replacement.length,
          });
          sessionCoordinator.notifyContentChange(fileId, applied.nextContent);

          const syncMounted = () => {
            const mounted = getEditorEngineForFile(fileId);
            if (!mounted) return false;
            if (mounted.getContent() !== applied.nextContent) {
              mounted.setContent(applied.nextContent);
            }
            mounted.jumpToLine(line, undefined, matchStart, applied.replacement.length);
            mounted.focus();
            return true;
          };
          if (!syncMounted() && typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => {
              syncMounted();
            });
          }
          syncAndInvalidateSearch();
        })();
        return;
      }

      const applied = replaceInText(targetEngine.getContent());
      if (!applied) {
        toast.info('Search results are out of date — refreshing matches', {
          id: 'search-replace-status',
        });
        syncAndInvalidateSearch();
        return;
      }

      targetEngine.setContent(applied.nextContent);
      targetEngine.jumpToLine(line, undefined, matchStart, applied.replacement.length);
      targetEngine.focus();
      syncAndInvalidateSearch();
    },
    [
      activeFileId,
      caseSensitive,
      effectiveQuery,
      engine,
      replaceText,
      syncAndInvalidateSearch,
      useRegex,
    ],
  );

  return {
    isReplacingAll,
    handleReplaceAllCurrentFile,
    handleReplaceAllEverywhere,
    handleReplaceSingleMatch,
  };
}
