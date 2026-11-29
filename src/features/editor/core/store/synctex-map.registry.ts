/**
 * Process-wide holder for the latest SyncTeX map.
 * Written by the compiler coordinator, read by navigation (detached preview bridge)
 * so navigation never needs to import the compiler subsystem.
 */
import type { SyncTeXMap } from '@/features/editor/domain/types/compiler.types';

let current: SyncTeXMap | null = null;

export const synctexMapRegistry = {
  get: (): SyncTeXMap | null => current,
  set: (map: SyncTeXMap | null): void => {
    current = map;
  },
};