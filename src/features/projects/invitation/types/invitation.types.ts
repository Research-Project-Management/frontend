export type ProjectMemberRole = 'owner' | 'coordinator' | 'contributor' | 'reviewer';

export type InvitationStatus = 'pending' | 'accepted' | 'declined' | 'revoked' | 'expired';

export interface ProjectInvitation {
  id: string;
  projectId: string;
  email: string;
  role: ProjectMemberRole;
  /** Never returned by the API; kept optional for compatibility with old cached data. */
  tokenHash?: string;
  status: InvitationStatus;
  invitedById: string;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
  project?: {
    id: string;
    name: string;
    identifier?: string | null;
    avatar?: string | null;
    description?: string | null;
  } | null;
  inviter?: {
    id: string;
    name: string;
    email?: string | null;
    avatar?: string | null;
  } | null;
}

export interface JoinByCodeInput {
  code: string;
}

export interface CreateInvitationInput {
  email: string;
  role?: ProjectMemberRole;
}
