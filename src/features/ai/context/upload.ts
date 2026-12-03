'use client';

import { useCallback, useRef, useState } from 'react';
import { aiNotify } from '../engine/notify';
import { uploadDocument } from '../transport/docs';
import type { SourceEntry, UploadingFile } from './source.port';

export function useFileUpload(spaceId?: string | null) {
  const [uploadingFiles, setUploadingFiles] = useState<UploadingFile[]>([]);
  const cancelledIdsRef = useRef<Set<string>>(new Set());

  const cancelUpload = useCallback((id: string) => {
    cancelledIdsRef.current.add(id);
    setUploadingFiles((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const uploadFiles = useCallback(
    async (
      files: File[],
      overrideSpaceId?: string | null,
    ): Promise<SourceEntry[]> => {
      if (!files.length) return [];

      const targetSpaceId =
        overrideSpaceId !== undefined ? overrideSpaceId : spaceId;

      const placeholders: UploadingFile[] = files.map((file, idx) => ({
        id: `upload-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        size: file.size,
        progress: 0,
        stage: 'uploading',
      }));

      setUploadingFiles((prev) => [...prev, ...placeholders]);

      const uploaded: SourceEntry[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const tempId = placeholders[i].id;
        try {
          const res = await uploadDocument(targetSpaceId, file, (progress) => {
            setUploadingFiles((prev) =>
              prev.map((item) =>
                item.id === tempId
                  ? {
                      ...item,
                      progress: progress.percent,
                      stage: progress.stage,
                    }
                  : item,
              ),
            );
          });
          if (res.id && !cancelledIdsRef.current.has(tempId)) {
            uploaded.push({
              id: res.id,
              name: res.name || file.name || 'Document',
              size: res.size ?? file.size,
              enabled: true,
              sourceType: 'upload',
            });
          }
        } catch (err) {
          if (!cancelledIdsRef.current.has(tempId)) {
            aiNotify.uploadFailed(file.name, err);
          }
        } finally {
          cancelledIdsRef.current.delete(tempId);
          setUploadingFiles((prev) => prev.filter((item) => item.id !== tempId));
        }
      }

      return uploaded;
    },
    [spaceId],
  );

  return {
    uploadingFiles,
    isUploading: uploadingFiles.length > 0,
    uploadFiles,
    cancelUpload,
  };
}
