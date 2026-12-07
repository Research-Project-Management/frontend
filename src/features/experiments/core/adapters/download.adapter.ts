'use client';

export function triggerTextFileDownload(
  filename: string,
  content: string,
  mimeType: string,
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  const payload = mimeType.startsWith('text/csv') ? `\ufeff${content}` : content;
  const blob = new Blob([payload], { type: mimeType });
  triggerBinaryBlobDownload(filename, blob);
}

export function triggerBinaryBlobDownload(filename: string, blob: Blob): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
