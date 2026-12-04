'use client';

import { useSpaceStore, type ActiveSpace } from '@/features/shell/store/space.store';

/**
 * Lightweight Anti-Corruption Layer (ACL) for Workspace Space Store.
 * Kept isolated from heavier external feature adapters (AI, Projects, Settings)
 * so stores and coordinators only pull the minimal Space dependency.
 */
export { useSpaceStore, type ActiveSpace };
