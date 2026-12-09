'use client';

import { downloadBinaryBlob, downloadTextFile } from '@/shared/lib/download';

export function triggerTextFileDownload(
  filename: string,
  content: string,
  mimeType: string,
): void {
  downloadTextFile(filename, content, mimeType);
}

export function triggerBinaryBlobDownload(filename: string, blob: Blob): void {
  downloadBinaryBlob(filename, blob);
}
