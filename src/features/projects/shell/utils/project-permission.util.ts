import type { ProjectPermissions } from '../types/project.types';

/**
 * Reads server-authoritative project permissions without deriving access from
 * role names in the UI.
 */
export function hasProjectPermission(
  permissions: ProjectPermissions | null | undefined,
  permission: string,
): boolean {
  return permissions?.allowedPermissions.includes(permission) ?? false;
}

export const PROJECT_PERMISSION = {
  PROJECT_READ: 'project:read',
  PROJECT_UPDATE: 'project:update',
  PROJECT_MANAGE_SETTINGS: 'project:manage_settings',
  PROJECT_MANAGE_MEMBERS: 'project:manage_members',
  CHAT_MANAGE: 'chat:manage',
  WORK_ITEM_READ: 'work_item:read',
  WORK_ITEM_CREATE: 'work_item:create',
  WORK_ITEM_UPDATE: 'work_item:update',
  WORK_ITEM_DELETE: 'work_item:delete',
  WORK_ITEM_MANAGE_LABELS: 'work_item:manage_labels',
  MILESTONE_READ: 'milestone:read',
  MILESTONE_CREATE: 'milestone:create',
  MILESTONE_UPDATE: 'milestone:update',
  DOCUMENT_READ: 'document:read',
  DOCUMENT_CREATE: 'document:create',
  DOCUMENT_UPDATE: 'document:update',
  DOCUMENT_DELETE: 'document:delete',
  DOCUMENT_COMPILE: 'document:compile',
  DOCUMENT_COMMENT: 'document:comment',
} as const;
