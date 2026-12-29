import {
  PERSONAL_SPACE_ALIASES,
  isPersonalSpaceId,
  isProjectSpaceId,
  getCanonicalPersonalSpaceId,
  resolveCanonicalSpaceId,
} from '@/shared/lib/space-scope';

export {
  PERSONAL_SPACE_ALIASES,
  isPersonalSpaceId,
  isProjectSpaceId,
  getCanonicalPersonalSpaceId,
  resolveCanonicalSpaceId,
};

/** Structural shape matching `ActiveSpace` without importing the Zustand store (avoids cycles). */
export interface SpaceDescriptor {
  readonly type: 'personal' | 'project';
  readonly spaceId: string | null;
}

export function resolveNullableSpaceId(activeSpace: SpaceDescriptor): string | null {
  if (activeSpace.type === 'project' && isProjectSpaceId(activeSpace.spaceId)) {
    return activeSpace.spaceId.trim();
  }
  return null;
}

/**
 * Resolves the single canonical spaceId:
 * - Project space -> project UUID
 * - Personal space -> authenticated userId (or `''` if unauthenticated)
 */
export function resolveSpaceId(
  activeSpace: SpaceDescriptor,
  ownerUserId?: string | null,
): string {
  const projectSpaceId = resolveNullableSpaceId(activeSpace);
  if (projectSpaceId) {
    return projectSpaceId;
  }
  if (ownerUserId && ownerUserId.trim()) {
    return ownerUserId.trim();
  }
  return getCanonicalPersonalSpaceId() ?? '';
}
