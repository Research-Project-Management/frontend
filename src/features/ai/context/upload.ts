'use client';

import { useCallback, useRef, useState } from 'react';
import { aiNotify } from '../engine/notify';
import { uploadDocument } from '../transport/docs';
import type { SourceEntry, UploadingFile } from './source.port';

const MAX_IMAGE_EDGE = 1600;

function isImageFile(file: File): boolean {
  if (file.type.startsWith('image/')) return true;
  return /\.(?:png|jpe?g|webp|gif)$/i.test(file.name);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

async function prepareImageDataUrl(file: File): Promise<string> {
  const rawUrl = await readFileAsDataUrl(file);
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return rawUrl;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const { width, height } = img;
      if (width <= MAX_IMAGE_EDGE && height <= MAX_IMAGE_EDGE && file.size <= 1_500_000) {
        resolve(rawUrl);
        return;
      }
      const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(width, height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      resolve(canvas.toDataURL(mime, 0.85));
    };
    img.onerror = () => resolve(rawUrl);
    img.src = rawUrl;
  });
}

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
          if (isImageFile(file)) {
            const imageDataUrl = await prepareImageDataUrl(file);
            if (imageDataUrl && !cancelledIdsRef.current.has(tempId)) {
              uploaded.push({
                id: `img-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
                name: file.name || 'Image',
                size: file.size,
                enabled: true,
                sourceType: 'image',
                imageDataUrl,
              });
            }
            continue;
          }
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
