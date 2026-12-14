/** Structural shape matching `ActiveSpace` without importing the Zustand store (avoids cycles). */
export interface SpaceDescriptor {
  readonly type: 'personal' | 'project';
  readonly spaceId: string | null;
}

export const PERSONAL_SPACE_ALIASES: ReadonlySet<string> = new Set([
  'personal',
  'me',
  'user',
  'default',
  'global',
  '__personal__',
]);

export type SpaceIdConvention =
  | 'empty'
  | 'personal'
  | 'user'
  | 'me'
  | 'companion';

const PERSONAL_SPACE_ID_BY_CONVENTION: Readonly<Record<SpaceIdConvention, string>> = {
  empty: '',
  personal: 'personal',
  user: 'user',
  me: 'me',
  companion: '__personal__',
};

export function isPersonalSpaceId(value: string | null | undefined): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  return PERSONAL_SPACE_ALIASES.has(trimmed.toLowerCase());
}

export function isProjectSpaceId(value: string | null | undefined): value is string {
  return !isPersonalSpaceId(value);
}

export function resolveNullableSpaceId(activeSpace: SpaceDescriptor): string | null {
  if (activeSpace.type === 'project' && isProjectSpaceId(activeSpace.spaceId)) {
    return activeSpace.spaceId.trim();
  }
  return null;
}

export function resolveSpaceId(
  activeSpace: SpaceDescriptor,
  convention: SpaceIdConvention = 'personal',
): string {
  const projectSpaceId = resolveNullableSpaceId(activeSpace);
  if (projectSpaceId) {
    return projectSpaceId;
  }
  return PERSONAL_SPACE_ID_BY_CONVENTION[convention];
}
