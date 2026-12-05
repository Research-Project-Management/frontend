import type { CompileReport } from '@/features/editor/domain/types/compiler.types';

export const MAX_COMPILE_LOG_LENGTH = 500_000;

export interface TargetCompileArtifact {
  readonly mainFile: string;
  readonly pdfUrl: string | null;
  readonly synctexUrl?: string | null;
  readonly report: CompileReport | null;
  readonly logs: string | null;
  readonly lastCompiledAt: Date | null;
}

export function trimCompileLog(rawLog: string | null | undefined): string | null {
  if (!rawLog) return null;
  return rawLog.length > MAX_COMPILE_LOG_LENGTH
    ? '... [truncated previous logs]\n' + rawLog.slice(rawLog.length - MAX_COMPILE_LOG_LENGTH)
    : rawLog;
}

export function revokeBlobUrlSafely(url: string | null | undefined): void {
  if (url && url.startsWith('blob:') && typeof URL !== 'undefined') {
    try {
      URL.revokeObjectURL(url);
    } catch {
      return;
    }
  }
}
