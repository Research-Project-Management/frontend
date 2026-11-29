import { useState, useEffect, useRef, useCallback } from 'react';
import type { ProjectVersionListItem } from '@/features/editor/domain/types/history.types';

export type HistoryFilter = 'all' | 'labelled';

export function getPreviousVersion(
  versions: ProjectVersionListItem[],
  version: number | null,
): number | null {
  if (version === null) return null;
  const idx = versions.findIndex((v) => v.version === version);
  if (idx >= 0 && idx < versions.length - 1) {
    return versions[idx + 1].version;
  }
  return null;
}

export function useHistoryState(initialVersion?: number) {
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [targetVersion, setTargetVersion] = useState<number | null>(initialVersion ?? null);
  const [customBaseVersion, setCustomBaseVersion] = useState<number | null>(null);
  const [activeFile, setActiveFile] = useState<string | null>(null);

  const [confirmRestore, setConfirmRestore] = useState(false);
  const [confirmFileRestore, setConfirmFileRestore] = useState(false);
  const skipNextRestoreResetRef = useRef(false);

  const prevSelectionRef = useRef({
    file: activeFile,
    base: customBaseVersion,
    target: targetVersion,
  });

  useEffect(() => {
    const prev = prevSelectionRef.current;
    if (
      (prev.file && prev.file !== activeFile) ||
      prev.base !== customBaseVersion ||
      (prev.target !== null && prev.target !== targetVersion)
    ) {
      setConfirmFileRestore(false);
    }
    if (prev.target !== null && prev.target !== targetVersion) {
      if (skipNextRestoreResetRef.current) {
        skipNextRestoreResetRef.current = false;
      } else {
        setConfirmRestore(false);
      }
    }
    prevSelectionRef.current = {
      file: activeFile,
      base: customBaseVersion,
      target: targetVersion,
    };
  }, [activeFile, customBaseVersion, targetVersion]);

  const selectVersion = useCallback(
    (version: number, shiftKey = false) => {
      if (shiftKey && targetVersion !== null && version !== targetVersion) {
        const older = Math.min(version, targetVersion);
        const newer = Math.max(version, targetVersion);
        setCustomBaseVersion(older);
        setTargetVersion(newer);
        return;
      }
      setTargetVersion(version);
      setCustomBaseVersion(null);
    },
    [targetVersion],
  );

  const compareFromVersion = useCallback(
    (version: number, versions: ProjectVersionListItem[]) => {
      if (targetVersion !== null && version !== targetVersion) {
        const older = Math.min(version, targetVersion);
        const newer = Math.max(version, targetVersion);
        setCustomBaseVersion(older);
        setTargetVersion(newer);
        return;
      }
      const latest = versions[0]?.version ?? null;
      if (latest !== null && latest !== version) {
        setCustomBaseVersion(Math.min(version, latest));
        setTargetVersion(Math.max(version, latest));
      }
    },
    [targetVersion],
  );

  const clearCustomCompare = useCallback(() => {
    setCustomBaseVersion(null);
  }, []);

  const requestRestoreVersion = useCallback(
    (version: number) => {
      if (version !== targetVersion) {
        skipNextRestoreResetRef.current = true;
        setTargetVersion(version);
        setCustomBaseVersion(null);
      }
      setConfirmRestore(true);
    },
    [targetVersion],
  );

  return {
    filter,
    setFilter,
    targetVersion,
    setTargetVersion,
    customBaseVersion,
    clearCustomCompare,
    activeFile,
    setActiveFile,
    confirmRestore,
    setConfirmRestore,
    confirmFileRestore,
    setConfirmFileRestore,
    selectVersion,
    compareFromVersion,
    requestRestoreVersion,
  };
}

export function useHistoryAutoSelect(
  versions: ProjectVersionListItem[],
  sidebarFiles: { path: string; isChanged?: boolean }[],
  state: ReturnType<typeof useHistoryState>,
) {
  const { targetVersion, setTargetVersion, activeFile, setActiveFile } = state;

  useEffect(() => {
    if (versions.length === 0) return;
    if (targetVersion === null || !versions.some((v) => v.version === targetVersion)) {
      setTargetVersion(versions[0].version);
    }
  }, [versions, targetVersion, setTargetVersion]);

  useEffect(() => {
    if (sidebarFiles.length === 0) return;
    if (!activeFile || !sidebarFiles.some((f) => f.path === activeFile)) {
      const firstChanged = sidebarFiles.find((f) => f.isChanged);
      setActiveFile((firstChanged ?? sidebarFiles[0]).path);
    }
  }, [sidebarFiles, activeFile, setActiveFile]);
}
