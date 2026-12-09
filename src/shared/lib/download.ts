'use client';

/**
 * Global browser file download helpers with UTF-8 BOM support for CSV
 * and deferred ObjectURL revocation for cross-browser (Safari/Firefox) reliability.
 */
export function downloadBinaryBlob(filename: string, blob: Blob): void {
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

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8',
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  const payload = mimeType.startsWith('text/csv') ? `\ufeff${content}` : content;
  const blob = new Blob([payload], { type: mimeType });
  downloadBinaryBlob(filename, blob);
}
