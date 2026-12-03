/**
 * editing-capability.policy.ts
 *
 * Pure Domain Policy for Editor Session Capabilities & Mode Resolution.
 * Eliminates boolean soup (`isLocked` x `reviewMode` x `permissions.canEdit` x `permissions.canCompile`)
 * using Total TypeScript Discriminated Unions and exhaustive `assertNever` checks.
 *
 * Layer: Domain (zero React, Zustand, Next.js, SDK, or UI imports).
 */

export function assertNever(value: never, message?: string): never {
  throw new Error(message ?? `Unhandled discriminated union member: ${JSON.stringify(value)}`);
}

export interface WorkspacePermissionsSnapshot {
  readonly role?: string | null;
  readonly canEdit?: boolean | null;
  readonly canCompile?: boolean | null;
}

export type ServerPermissionGrant = 'unhydrated' | 'revoked' | 'viewer' | 'editor';

export type UserModeIntent = 'editing' | 'reviewing' | 'viewing';

export type SessionLockReason = 'server-revoked' | 'server-viewer' | 'user-viewing';

export type EffectiveSessionMode =
  | {
      readonly mode: 'viewing';
      readonly lockReason: SessionLockReason;
      readonly canUnlock: boolean;
      readonly canCompile: boolean;
    }
  | {
      readonly mode: 'reviewing';
      readonly canCompile: boolean;
    }
  | {
      readonly mode: 'editing';
      readonly canCompile: boolean;
    };

const READ_ONLY_ROLES: ReadonlySet<string> = new Set([
  'viewer',
  'reviewer',
  'read-only',
  'readonly',
  'guest',
]);

const EDITABLE_ROLES: ReadonlySet<string> = new Set([
  'owner',
  'admin',
  'coordinator',
  'editor',
  'contributor',
  'member',
  'write',
]);

export function deriveServerPermissionGrant(
  permissions?: WorkspacePermissionsSnapshot | null,
): ServerPermissionGrant {
  if (!permissions) {
    return 'unhydrated';
  }
  const normalizedRole = (permissions.role ?? '').trim().toLowerCase();
  if (normalizedRole === 'revoked') {
    return 'revoked';
  }
  if (permissions.canEdit === false) {
    return 'viewer';
  }
  if (permissions.canEdit === true) {
    return 'editor';
  }
  if (normalizedRole && READ_ONLY_ROLES.has(normalizedRole)) {
    return 'viewer';
  }
  if (normalizedRole && EDITABLE_ROLES.has(normalizedRole)) {
    return 'editor';
  }
  // Fail-closed: when a permissions snapshot is present without explicit `canEdit: true`
  // or a recognized editable role, default to read-only `'viewer'`.
  return 'viewer';
}

export function resolveCanCompile(
  grant: ServerPermissionGrant,
  permissions?: WorkspacePermissionsSnapshot | null,
): boolean {
  switch (grant) {
    case 'revoked':
      return false;
    case 'viewer':
      return permissions?.canCompile === true;
    case 'editor':
    case 'unhydrated':
      return permissions?.canCompile !== false;
    default:
      return assertNever(grant);
  }
}

export interface ResolveEffectiveSessionModeParams {
  readonly grant: ServerPermissionGrant;
  readonly userModeIntent: UserModeIntent;
  readonly permissions?: WorkspacePermissionsSnapshot | null;
}

/**
 * Pure GoF State resolution mapping `(ServerPermissionGrant, UserModeIntent)` to a single
 * mutually-exclusive `EffectiveSessionMode` discriminated union.
 *
 * Key invariants guaranteed by construction:
 * 1. `{ isLocked: true, reviewMode: true }` is impossible (`mode` is a single discriminant).
 * 2. `grant === 'revoked' | 'viewer'` always yields `mode: 'viewing'` (`reviewMode === false`).
 * 3. `grant === 'editor'` with `userModeIntent === 'viewing'` stays `mode: 'viewing'` (`canUnlock: true`),
 *    so `access:updated` (`canEdit: true`) never forcibly unlocks a user who chose Viewing mode.
 */
export function resolveEffectiveSessionMode(
  params: ResolveEffectiveSessionModeParams,
): EffectiveSessionMode {
  const { grant, userModeIntent, permissions } = params;
  const canCompile = resolveCanCompile(grant, permissions);

  switch (grant) {
    case 'revoked':
      return {
        mode: 'viewing',
        lockReason: 'server-revoked',
        canUnlock: false,
        canCompile: false,
      };
    case 'viewer':
      return {
        mode: 'viewing',
        lockReason: 'server-viewer',
        canUnlock: false,
        canCompile,
      };
    case 'editor':
    case 'unhydrated': {
      switch (userModeIntent) {
        case 'viewing':
          return {
            mode: 'viewing',
            lockReason: 'user-viewing',
            canUnlock: true,
            canCompile,
          };
        case 'reviewing':
          return {
            mode: 'reviewing',
            canCompile,
          };
        case 'editing':
          return {
            mode: 'editing',
            canCompile,
          };
        default:
          return assertNever(userModeIntent);
      }
    }
    default:
      return assertNever(grant);
  }
}

export function isServerGrantEditable(grant: ServerPermissionGrant): boolean {
  switch (grant) {
    case 'editor':
    case 'unhydrated':
      return true;
    case 'viewer':
    case 'revoked':
      return false;
    default:
      return assertNever(grant);
  }
}

export function isEffectiveSessionReadOnly(effective: EffectiveSessionMode): boolean {
  return effective.mode === 'viewing';
}

export function isEffectiveReviewMode(effective: EffectiveSessionMode): boolean {
  return effective.mode === 'reviewing';
}

export function deriveConstrainedLegacyFlags(params: ResolveEffectiveSessionModeParams): {
  readonly isLocked: boolean;
  readonly reviewMode: boolean;
  readonly effectiveMode: EffectiveSessionMode;
} {
  const effectiveMode = resolveEffectiveSessionMode(params);
  return {
    isLocked: effectiveMode.mode === 'viewing',
    reviewMode: effectiveMode.mode === 'reviewing',
    effectiveMode,
  };
}

export function resolveNextUserModeIntent(
  currentIntent: UserModeIntent,
  requestedIntent: UserModeIntent,
  grant: ServerPermissionGrant,
): UserModeIntent {
  if (!isServerGrantEditable(grant) && requestedIntent !== 'viewing') {
    return currentIntent;
  }
  return requestedIntent;
}

export function getSessionModeLabel(mode: EffectiveSessionMode['mode']): string {
  switch (mode) {
    case 'viewing':
      return 'Viewing';
    case 'reviewing':
      return 'Reviewing';
    case 'editing':
      return 'Editing';
    default:
      return assertNever(mode);
  }
}

export function getSessionModeTooltip(mode: EffectiveSessionMode['mode']): string {
  switch (mode) {
    case 'viewing':
      return 'Viewing mode (Read-only, edits prevented)';
    case 'reviewing':
      return 'Reviewing mode (Track changes active)';
    case 'editing':
      return 'Editing mode (Direct editing)';
    default:
      return assertNever(mode);
  }
}
