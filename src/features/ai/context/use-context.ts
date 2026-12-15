'use client';

import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import { STORAGE_KEYS, safeGetStorage, safeSetStorage } from '@/config/storage-keys';
import {
  getStoredAutonomyLevel,
  getStoredPresetId,
  setStoredAutonomyLevel,
  setStoredPresetId,
  subscribeStoredAutonomyLevel,
  subscribeStoredPresetId,
} from '../transport/flux';
import type { AutonomyLevel } from '../types/context';
import {
  getRagDocumentId,
  sourceEntryToAttachedPayload,
  sourcesToAttachments,
  type SourceEntry,
  type SourceType,
} from './source.port';
import { useFileUpload } from './upload';

const STORAGE_KEY_WEB_SITES = STORAGE_KEYS.AI_WEB_SEARCH_SITES;
const DEFAULT_WEB_SITES: string[] = [];
const getServerAutonomySnapshot = (): AutonomyLevel => 'balanced';
const getServerPresetSnapshot = (): string | null => null;

function readSavedWebSites(): string[] {
  const raw = safeGetStorage(STORAGE_KEY_WEB_SITES);
  if (!raw) return DEFAULT_WEB_SITES;
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(raw);
  } catch (_err) {
    // Ignore malformed saved JSON
  }
  if (Array.isArray(parsed)) {
    return parsed.filter((x): x is string => typeof x === 'string');
  }
  return DEFAULT_WEB_SITES;
}

export interface UseTurnContextOptions {
  spaceId?: string | null;
  initialSources?: SourceEntry[];
}

export function useTurnContext({
  spaceId = null,
  initialSources = [],
}: UseTurnContextOptions = {}) {
  const [sources, setSources] = useState<SourceEntry[]>(initialSources);
  const [webSearchEnabled, setWebSearchEnabled] = useState(false);
  const [webSearchSites, setWebSearchSitesState] = useState<string[]>(
    readSavedWebSites,
  );
  const [planMode, setPlanMode] = useState(false);
  const autonomyLevel = useSyncExternalStore(
    subscribeStoredAutonomyLevel,
    getStoredAutonomyLevel,
    getServerAutonomySnapshot,
  );
  const setAutonomyLevel = useCallback((next: AutonomyLevel) => {
    setStoredAutonomyLevel(next);
  }, []);
  const presetId = useSyncExternalStore(
    subscribeStoredPresetId,
    getStoredPresetId,
    getServerPresetSnapshot,
  );
  const setPresetId = useCallback((next: string | null) => {
    setStoredPresetId(next);
  }, []);

  const { uploadingFiles, isUploading, uploadFiles, cancelUpload } =
    useFileUpload(spaceId);

  const enabledDocumentIds = useMemo(
    () =>
      sources
        .filter((s) => s.enabled)
        .map(getRagDocumentId)
        .filter((id): id is string => Boolean(id)),
    [sources],
  );

  const attachedSources = useMemo(
    () =>
      sources.filter((s) => s.enabled).map(sourceEntryToAttachedPayload),
    [sources],
  );

  const attachments = useMemo(() => sourcesToAttachments(sources), [sources]);

  const addSources = useCallback(
    (
      entries: Array<
        Pick<SourceEntry, 'id' | 'name'> & {
          size?: number;
          sourceType?: SourceType;
          enabled?: boolean;
          imageDataUrl?: string;
          itemId?: string;
          fileId?: string;
          ragDocId?: string;
          hasPdf?: boolean;
          indexed?: boolean;
        }
      >,
    ) => {
      if (!entries.length) return;
      setSources((prev) => {
        const next = [...prev];
        for (const item of entries) {
          if (!item.id) continue;
          const idx = next.findIndex((s) => s.id === item.id);
          if (idx === -1) {
            next.push({
              id: item.id,
              name: item.name || item.id,
              size: item.size,
              sourceType: item.sourceType ?? 'upload',
              enabled: item.enabled ?? true,
              ...(item.imageDataUrl ? { imageDataUrl: item.imageDataUrl } : {}),
              ...(item.itemId ? { itemId: item.itemId } : {}),
              ...(item.fileId ? { fileId: item.fileId } : {}),
              ...(item.ragDocId ? { ragDocId: item.ragDocId } : {}),
              ...(item.hasPdf !== undefined ? { hasPdf: item.hasPdf } : {}),
              ...(item.indexed !== undefined ? { indexed: item.indexed } : {}),
            });
          } else {
            next[idx] = {
              ...next[idx],
              name:
                next[idx].name === next[idx].id && item.name
                  ? item.name
                  : next[idx].name,
              size: item.size ?? next[idx].size,
              sourceType: item.sourceType ?? next[idx].sourceType,
              itemId: item.itemId ?? next[idx].itemId,
              fileId: item.fileId ?? next[idx].fileId,
              ragDocId: item.ragDocId ?? next[idx].ragDocId,
              hasPdf: item.hasPdf ?? next[idx].hasPdf,
              indexed: item.indexed ?? next[idx].indexed,
            };
          }
        }
        return next;
      });
    },
    [],
  );

  const removeSource = useCallback(
    (id: string) => {
      if (id.startsWith('upload-')) {
        cancelUpload(id);
        return;
      }
      setSources((prev) => prev.filter((s) => s.id !== id));
    },
    [cancelUpload],
  );

  const toggleSource = useCallback((id: string) => {
    setSources((prev) =>
      prev.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)),
    );
  }, []);

  const clearSources = useCallback(() => {
    setSources([]);
  }, []);

  const handleUploadFiles = useCallback(
    async (files: File[], overrideSpaceId?: string | null) => {
      const uploaded = await uploadFiles(files, overrideSpaceId);
      if (uploaded.length > 0) {
        addSources(uploaded);
      }
      return uploaded;
    },
    [uploadFiles, addSources],
  );

  const setWebSearchSites = useCallback((sites: string[]) => {
    setWebSearchSitesState(sites);
    safeSetStorage(STORAGE_KEY_WEB_SITES, JSON.stringify(sites));
  }, []);

  const restoreAttachments = useCallback(
    (
      items: readonly {
        id: string;
        name: string;
        size?: number;
        sourceType?: string;
      }[],
    ) => {
      addSources(
        items.map((a) => ({
          id: a.id,
          name: a.name,
          size: a.size,
          enabled: true,
          sourceType:
            a.sourceType === 'library' || a.sourceType === 'paper'
              ? a.sourceType
              : 'upload',
        })),
      );
    },
    [addSources],
  );

  const composerContextProps = useMemo(
    () => ({
      sources,
      uploadingFiles,
      isUploading,
      onUploadFiles: handleUploadFiles,
      onRemoveSource: removeSource,
      onToggleSource: toggleSource,
      webSearchEnabled,
      webSearchSites,
      onWebSearchChange: setWebSearchEnabled,
      onWebSearchSitesChange: setWebSearchSites,
      planMode,
      onPlanModeChange: setPlanMode,
      autonomyLevel,
      onAutonomyLevelChange: setAutonomyLevel,
      presetId,
      onPresetIdChange: setPresetId,
    }),
    [
      sources,
      uploadingFiles,
      isUploading,
      handleUploadFiles,
      removeSource,
      toggleSource,
      webSearchEnabled,
      webSearchSites,
      setWebSearchSites,
      planMode,
      autonomyLevel,
      setAutonomyLevel,
      presetId,
      setPresetId,
    ],
  );

  return {
    sources,
    enabledDocumentIds,
    attachedSources,
    attachments,
    uploadingFiles,
    isUploading,
    webSearchEnabled,
    setWebSearchEnabled,
    webSearchSites,
    setWebSearchSites,
    planMode,
    setPlanMode,
    autonomyLevel,
    setAutonomyLevel,
    presetId,
    setPresetId,
    addSources,
    restoreAttachments,
    composerContextProps,
    removeSource,
    toggleSource,
    clearSources,
    uploadFiles: handleUploadFiles,
  };
}
