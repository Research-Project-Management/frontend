'use client';

/**
 * use-log-viewer-actions.ts
 *
 * Dedicated hook encapsulating viewer logs actions and notifications:
 * - Snippet copy to clipboard
 * - Error explanation lookup with fallback feedback
 * - Quick fix execution (replacement, end tag insertion, preamble insertion)
 * - AI fix application
 * - Auxiliary / output file downloading
 * Location: `features/editor/subsystems/compiler/ui/hooks/useLogViewerActions.ts`
 */

import { useCallback } from 'react';
import { toast } from 'sonner';
import type { LogEntry } from '@/features/editor/domain/types/compiler.types';
import type { IEditorEngine } from '@/features/editor/domain/types/ports/editor-engine.port';
import type { AiErrorFixResult } from '@/features/editor/domain/ai/ai-error-assist';
import {
  downloadAuxFileUrl,
  downloadAllArtifactsZipUrl,
  fetchArtifactBlob,
} from '@/features/editor/sdk/pages.service';
import { aiCoordinator } from '@/features/editor/subsystems/ai';
import { usePageStore, workspaceCoordinator, editorCommandBus } from '@/features/editor/core';
import { DEFAULT_MAIN_FILE } from '@/features/editor/domain/constants/editor.constants';

export interface ProjectFileCandidate {
  id: string;
  title?: string;
  name?: string;
  path?: string;
}

function normalizeLogPath(filePath: string): string {
  return filePath.replace(/\\/g, '/').replace(/^(?:\.\/)+/, '').replace(/^\/+/, '');
}

export function resolveProjectFileByLogPath<T extends ProjectFileCandidate>(
  logFile: string | undefined,
  mainFile: string,
  projectFiles: T[],
): T | undefined {
  const rawTarget = (logFile || '').trim() || mainFile;
  const normalizedTarget = normalizeLogPath(rawTarget);
  if (!normalizedTarget || projectFiles.length === 0) return undefined;
  const targetLower = normalizedTarget.toLowerCase();

  const getCandidates = (file: T): string[] =>
    [file.path, file.title, file.name].filter((value): value is string => Boolean(value)).map(normalizeLogPath);

  return (
    projectFiles.find((file) => getCandidates(file).some((candidate) => candidate === normalizedTarget)) ||
    projectFiles.find((file) => getCandidates(file).some((candidate) => candidate.toLowerCase() === targetLower)) ||
    projectFiles.find((file) =>
      getCandidates(file).some((candidate) => candidate.toLowerCase().endsWith(`/${targetLower}`)),
    )
  );
}

export interface UseLogViewerActionsOptions {
  engine?: (Pick<IEditorEngine, 'jumpToLine'> & Partial<Pick<IEditorEngine, 'getContent' | 'setContent' | 'insertText'>>) | null;
  projectId?: string;
}

export function useLogViewerActions({
  engine,
  projectId,
}: UseLogViewerActionsOptions = {}) {
  const applyAiFix = useCallback(
    (
      entry: LogEntry,
      fix: AiErrorFixResult,
      onOutcome?: (outcome: 'proposed' | 'applied') => void,
    ) => {
      const pageStore = usePageStore.getState();
      const configuredMainFile = pageStore.mainFilePath || DEFAULT_MAIN_FILE;
      let targetFileId = pageStore.activeFilePage?.id || pageStore.currentPage?.id || configuredMainFile;
      let targetFileName = pageStore.activeFilePage?.title || configuredMainFile;

      if (entry.file) {
        const projectFiles = (workspaceCoordinator.getProjectFiles() || []) as ProjectFileCandidate[];
        const found = resolveProjectFileByLogPath(entry.file, configuredMainFile, projectFiles);
        if (found) {
          targetFileId = found.id;
          targetFileName = found.title || found.name || entry.file.replace(/^\/+/, '');
        }
      }

      if (targetFileId !== pageStore.activeFilePage?.id) {
        editorCommandBus.dispatch({
          type: 'navigation:open-tab',
          fileId: targetFileId,
          title: targetFileName,
        });
      }

      const startLine = fix.startLine || entry.line;
      const endLine = fix.endLine && startLine && fix.endLine >= startLine ? fix.endLine : startLine;

      const cleanTitle = (fix.explanation || entry.message || 'Fix issue')
        .replace(/^(ai\s*fix|latex\s*error|error):\s*/i, '')
        .split(/[.\n]/)[0]
        ?.trim() || 'Proposed fix';

      // Consistent Flow: Always propose interactive Diff for user review (Tab to Accept, Esc to Reject)
      const proposed = aiCoordinator.proposeDiff(targetFileId, fix.fixedSnippet, {
        line: startLine,
        endLine,
        title: cleanTitle.length > 50 ? `${cleanTitle.slice(0, 47)}...` : cleanTitle,
      });

      if (proposed) {
        onOutcome?.('proposed');
        return;
      }

      if (
        engine &&
        typeof engine.getContent === 'function' &&
        typeof engine.setContent === 'function' &&
        startLine &&
        startLine >= 1
      ) {
        const content = engine.getContent();
        const lines = content.split('\n');
        const startIdx = Math.min(startLine - 1, Math.max(0, lines.length - 1));
        const endIdx = Math.min((endLine || startLine) - 1, Math.max(startIdx, lines.length - 1));
        lines.splice(startIdx, endIdx - startIdx + 1, fix.fixedSnippet);
        engine.setContent(lines.join('\n'));
        onOutcome?.('applied');
      }
      // Notice: Do NOT call onCompile?.() immediately on diff proposal — compile only after diff is accepted!
    },
    [engine],
  );

  const triggerBlobDownload = useCallback((blobUrl: string, filename: string) => {
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);
  }, []);

  const downloadFile = useCallback(
    (filename: string) => {
      if (!projectId) {
        toast.error('Build output is not available for this document', { id: 'download-aux' });
        return;
      }
      const url = downloadAuxFileUrl(projectId, filename);
      void fetchArtifactBlob(url).then((fetched) => {
        if (!fetched) {
          toast.error(`Could not download ${filename}`, { id: 'download-aux' });
          return;
        }
        triggerBlobDownload(fetched.url, filename);
      });
    },
    [projectId, triggerBlobDownload],
  );

  const downloadAllArtifacts = useCallback(() => {
    if (!projectId) {
      toast.error('Build output is not available for this document', { id: 'download-all-aux' });
      return;
    }
    const url = downloadAllArtifactsZipUrl(projectId);
    void fetchArtifactBlob(url).then((fetched) => {
      if (!fetched) {
        toast.error('Could not download build output archive', { id: 'download-all-aux' });
        return;
      }
      triggerBlobDownload(fetched.url, `project-${projectId}-artifacts.zip`);
    });
  }, [projectId, triggerBlobDownload]);

  return {
    applyAiFix,
    downloadFile,
    downloadAllArtifacts,
  };
}
