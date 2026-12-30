import {
  isPersonalSpaceId,
  isProjectSpaceId,
  resolveCanonicalSpaceId,
} from '@/shared/lib/space-scope';

export {
  isPersonalSpaceId,
  isProjectSpaceId,
  resolveCanonicalSpaceId,
};

/** Structural shape matching `ActiveSpace` without importing the Zustand store (avoids cycles). */
export interface SpaceDescriptor {
  readonly type: 'personal' | 'project';
  readonly spaceId: string;
}

export function resolveNullableSpaceId(activeSpace: SpaceDescriptor): string | null {
  if (activeSpace.spaceId.trim()) {
    return activeSpace.spaceId.trim();
  }
  return null;
}

/** Resolves the single transport scope used by every API/cache boundary. */
export function resolveSpaceId(activeSpace: SpaceDescriptor): string {
  return resolveCanonicalSpaceId(resolveNullableSpaceId(activeSpace));
}
