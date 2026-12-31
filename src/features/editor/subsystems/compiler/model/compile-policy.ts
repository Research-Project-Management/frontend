import type { CompileMode } from '@/features/editor/domain/types/compiler.types';

export const COMPILATION_TIMEOUTS_MS = {
  auto: 40_000,
  draft: 45_000,
  full: 60_000,
} as const;

export interface CompileTimeoutInput {
  mode?: CompileMode;
  priority?: 'manual' | 'auto';
}

/**
 * Keeps user-visible compile latency bounded and makes the policy testable
 * without involving the compiler transport or React state.
 */
export function resolveCompileTimeoutMs({ mode, priority }: CompileTimeoutInput = {}): number {
  if (priority === 'auto') return COMPILATION_TIMEOUTS_MS.auto;
  if (mode === 'draft') return COMPILATION_TIMEOUTS_MS.draft;
  return COMPILATION_TIMEOUTS_MS.full;
}
