/**
 * core/sdk/index.ts
 *
 * Single Deep-Module seam encapsulating Editor infrastructure SDK clients
 * so `shell/` and `subsystems/` never reach directly into `sdk/`.
 */
export * from '@/features/editor/sdk/pages.service';
export * from '@/features/editor/sdk/pages/types';
export * from '@/features/editor/sdk/pages/git.client';
export * from '@/features/editor/sdk/pages/templates.client';
export * from '@/features/editor/sdk/pages/spelling.client';
export * from '@/features/editor/sdk/archive/zip-export';
