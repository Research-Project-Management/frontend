'use client';

import { useEffect, useState } from 'react';
import { fetchAuthorized, resolveFileUrl } from '@/shared/lib/file-client';

export interface AuthorizedImageStatus {
  src: string;
  isLoading: boolean;
  hasError: boolean;
}

/**
 * Fetches protected filestore binary image assets with `Authorization: Bearer`
 * headers and exposes lifecycle-managed Blob URL + loading/error status.
 */
export function useAuthorizedImageStatus(rawUrl?: string | null): AuthorizedImageStatus {
  const resolved = rawUrl ? resolveFileUrl(rawUrl) || '' : '';
  const isInlineOrBlob = resolved.startsWith('blob:') || resolved.startsWith('data:');
  const canCreateObjectUrl =
    typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';
  const [loaded, setLoaded] = useState<{
    sourceUrl: string;
    blobUrl: string;
    failed: boolean;
  }>({
    sourceUrl: '',
    blobUrl: '',
    failed: false,
  });

  useEffect(() => {
    if (!resolved || isInlineOrBlob || !canCreateObjectUrl) {
      return undefined;
    }

    let active = true;
    let createdUrl = '';
    const controller = new AbortController();

    fetchAuthorized(resolved, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setLoaded({ sourceUrl: resolved, blobUrl: createdUrl, failed: false });
      })
      .catch(() => {
        if (active) {
          setLoaded({ sourceUrl: resolved, blobUrl: '', failed: true });
        }
      });

    return () => {
      active = false;
      controller.abort();
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [resolved, isInlineOrBlob, canCreateObjectUrl]);

  if (!resolved) {
    return { src: '', isLoading: false, hasError: true };
  }
  if (isInlineOrBlob) {
    return { src: resolved, isLoading: false, hasError: false };
  }
  if (!canCreateObjectUrl) {
    return { src: '', isLoading: false, hasError: true };
  }
  if (loaded.sourceUrl !== resolved) {
    return { src: '', isLoading: true, hasError: false };
  }
  return {
    src: loaded.blobUrl,
    isLoading: false,
    hasError: loaded.failed || !loaded.blobUrl,
  };
}

/**
 * Fetches protected filestore binary image assets with `Authorization: Bearer`
 * headers and exposes a lifecycle-managed Blob URL for `<img>` tags.
 */
export function useAuthorizedImageSrc(rawUrl?: string | null): string {
  return useAuthorizedImageStatus(rawUrl).src;
}
