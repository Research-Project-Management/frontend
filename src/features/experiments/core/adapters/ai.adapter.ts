'use client';

import { useAiCompanionStore } from '@/features/ai/engine/shell';

/**
 * Anti-Corruption Layer (ACL) for AI Companion handoff and cross-module URL generation.
 * Keeps `experiments/ui` completely isolated from sibling feature internals.
 */
export function openCompanionWithExperimentPrompt(
  promptText: string,
  spaceId: string | null,
  isProject: boolean,
): void {
  const trimmed = promptText.trim();
  if (!trimmed) return;
  const projectScopeId = isProject && spaceId ? spaceId : null;
  useAiCompanionStore.getState().setPendingPrompt({
    text: trimmed,
    spaceId: projectScopeId,
    projectId: projectScopeId,
  });
}

export function buildLibraryPaperHref(
  paperId: string,
  spaceId: string | null,
  isProject: boolean,
): string {
  const cleanPaperId = encodeURIComponent(paperId.trim());
  if (isProject && spaceId) {
    return `/library/papers/${cleanPaperId}?projectId=${encodeURIComponent(spaceId)}`;
  }
  return `/library/papers/${cleanPaperId}`;
}

export function buildWorkItemHref(spaceId: string, itemKey: string): string {
  return `/projects/${encodeURIComponent(spaceId)}/work-items?itemId=${encodeURIComponent(itemKey)}`;
}

export function buildExperimentPageHref(
  pageId: string,
  spaceId: string | null,
  isProject: boolean,
  fileId?: string | null,
): string {
  const cleanPageId = encodeURIComponent(pageId.trim());
  const basePath =
    isProject && spaceId
      ? `/projects/${encodeURIComponent(spaceId)}/pages/${cleanPageId}`
      : `/pages/${cleanPageId}`;
  const cleanFileId = fileId?.trim();
  return cleanFileId ? `${basePath}?file=${encodeURIComponent(cleanFileId)}` : basePath;
}
