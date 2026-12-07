import { useState, useEffect, useMemo, useCallback } from 'react';
import { toast } from 'sonner';
import { logger } from '@/shared/lib/logger';
import {
  fetchArtifactBlob,
  listAuxFiles,
} from '@/features/editor/core/sdk';
import type { AuxFileItem } from '@/features/editor/core/sdk';
import type { CompileReport } from '@/features/editor/domain/types/compiler.types';

export interface UseLogArtifactsParams {
  scratchTargetId: string | null;
  isCompileActive: boolean;
  compileReport: CompileReport | null | undefined;
  lastCompiledAt: Date | null;
  log: string;
  downloadFile: (fileName: string) => void;
}

export function useLogArtifacts({
  scratchTargetId,
  isCompileActive,
  compileReport,
  lastCompiledAt,
  log,
  downloadFile,
}: UseLogArtifactsParams) {
  const compileStamp = `${lastCompiledAt ? new Date(lastCompiledAt).getTime() : 0}:${compileReport ? 1 : 0}`;
  const [fetchedAux, setFetchedAux] = useState<{
    targetId: string;
    compileStamp: string;
    files: AuxFileItem[];
  }>({
    targetId: '',
    compileStamp: '',
    files: [],
  });

  useEffect(() => {
    if (!scratchTargetId || isCompileActive) {
      return undefined;
    }
    let isMounted = true;
    listAuxFiles(scratchTargetId)
      .then((files) => {
        if (isMounted) setFetchedAux({ targetId: scratchTargetId, compileStamp, files });
      })
      .catch((err) => {
        if (isMounted) {
          logger.warn('[CompilerLogs] Failed to fetch auxiliary files list', { error: err });
          setFetchedAux({ targetId: scratchTargetId, compileStamp, files: [] });
        }
      });
    return () => {
      isMounted = false;
    };
  }, [scratchTargetId, isCompileActive, compileStamp]);

  const auxFiles = useMemo(
    () => (scratchTargetId && fetchedAux.targetId === scratchTargetId ? fetchedAux.files : []),
    [scratchTargetId, fetchedAux],
  );

  const outputFiles = useMemo(() => auxFiles.map((f) => f.name), [auxFiles]);

  const handleDownloadRawLog = useCallback(() => {
    if (!log || !log.trim()) {
      toast.info('No compilation logs available to download', { id: 'download-raw-log' });
      return;
    }
    const blob = new Blob([log], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'output.log';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [log]);

  const handleDownloadFullRawLog = useCallback(() => {
    const artifactUrl = compileReport?.logMeta?.logArtifactUrl;
    if (artifactUrl) {
      void fetchArtifactBlob(artifactUrl)
        .then((fetched) => {
          if (fetched) {
            const a = document.createElement('a');
            a.href = fetched.url;
            a.download = 'output.log';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(fetched.url);
          } else {
            handleDownloadRawLog();
          }
        })
        .catch(() => {
          handleDownloadRawLog();
        });
      return;
    }
    if (compileReport?.logMeta?.truncated && scratchTargetId) {
      downloadFile('output.log');
      return;
    }
    handleDownloadRawLog();
  }, [
    compileReport?.logMeta?.logArtifactUrl,
    compileReport?.logMeta?.truncated,
    scratchTargetId,
    downloadFile,
    handleDownloadRawLog,
  ]);

  const handleDownloadOutputFile = useCallback(
    (fileName: string) => {
      if (fileName === 'output.log' && log && log.trim()) {
        handleDownloadRawLog();
      } else {
        downloadFile(fileName);
      }
    },
    [downloadFile, handleDownloadRawLog, log],
  );

  return {
    auxFiles,
    outputFiles,
    handleDownloadRawLog,
    handleDownloadFullRawLog,
    handleDownloadOutputFile,
  };
}
