import {
  contractDeletePath,
  contractGet,
  contractGetPath,
  contractPost,
  contractPostPath,
} from '@/shared/lib/contract-api';
import type {
  ProjectInvitation,
  CreateInvitationInput,
  JoinByCodeInput,
} from '../types/invitation.types';

interface InvitationActionResponse {
  message: string;
  projectId: string;
  spaceId?: string;
}

interface InvitationMessageResponse {
  message: string;
}

interface CreateInvitationResponse {
  message: string;
  invitation: ProjectInvitation;
  token: string;
}

// ── Query Keys Factory ────────────────────────────────────────────────────────

export const invitationKeys = {
  myInvitations: ['project-invitations', 'me'] as const,
  projectInvitations: (projectId: string) =>
    ['project-invitations', projectId] as const,
};

// ── HTTP API Methods ──────────────────────────────────────────────────────────

/**
 * Fetch all pending incoming invitations for the current user.
 */
export const fetchMyInvitations = async (
  signal?: AbortSignal,
): Promise<ProjectInvitation[]> => {
  return contractGet('/api/v1/projects/invitations/me', { signal });
};

/**
 * Accept an incoming project invitation.
 */
export const acceptProjectInvitation = async (
  invitationId: string,
): Promise<InvitationActionResponse> => {
  return contractPostPath<
    '/api/v1/projects/invitations/{invitationId}/accept',
    InvitationActionResponse
  >(
    '/api/v1/projects/invitations/{invitationId}/accept',
    { invitationId },
    undefined,
  );
};

/**
 * Decline an incoming project invitation.
 */
export const declineProjectInvitation = async (
  invitationId: string,
): Promise<InvitationMessageResponse> => {
  return contractPostPath<
    '/api/v1/projects/invitations/{invitationId}/decline',
    InvitationMessageResponse
  >(
    '/api/v1/projects/invitations/{invitationId}/decline',
    { invitationId },
    undefined,
  );
};

/**
 * Join a project via invite code, token, or project identifier.
 */
export const joinProjectByCode = async (
  data: JoinByCodeInput,
): Promise<InvitationActionResponse> => {
  return contractPost('/api/v1/projects/invitations/join', data);
};

/**
 * Fetch invitations for a specific project (owner view).
 */
export const fetchProjectInvitations = async (
  projectId: string,
  signal?: AbortSignal,
): Promise<ProjectInvitation[]> => {
  return contractGetPath<
    '/api/v1/spaces/{spaceId}/invitations',
    ProjectInvitation[]
  >('/api/v1/spaces/{spaceId}/invitations', { spaceId: projectId }, {
    signal,
  });
};

/**
 * Invite someone to a project.
 */
export const createProjectInvitation = async (
  projectId: string,
  data: CreateInvitationInput,
): Promise<CreateInvitationResponse> => {
  return contractPostPath<
    '/api/v1/spaces/{spaceId}/invitations',
    CreateInvitationResponse
  >('/api/v1/spaces/{spaceId}/invitations', { spaceId: projectId }, {
    email: data.email,
    role: data.role ?? 'contributor',
  });
};

/**
 * Revoke an outgoing invitation.
 */
export const revokeProjectInvitation = async (
  projectId: string,
  invitationId: string,
) => {
  return contractDeletePath(
    '/api/v1/spaces/{spaceId}/invitations/{invitationId}',
    { spaceId: projectId, invitationId },
  );
};

// ── Link Sharing API ────────────────────────────────────────────────────────

export interface ProjectLinkSharingConfig {
  enabled: boolean;
  editToken?: string;
  readOnlyToken?: string;
}

/**
 * Fetch link sharing settings for a project.
 */
export const fetchProjectLinkSharing = async (
  projectId: string,
  signal?: AbortSignal,
): Promise<ProjectLinkSharingConfig> => {
  return contractGetPath<
    '/api/v1/spaces/{spaceId}/link-sharing',
    ProjectLinkSharingConfig
  >('/api/v1/spaces/{spaceId}/link-sharing', { spaceId: projectId }, { signal });
};

/**
 * Enable/disable or regenerate link sharing for a project.
 */
export const toggleProjectLinkSharing = async (
  projectId: string,
  data: { enabled: boolean; regenerate?: boolean },
): Promise<ProjectLinkSharingConfig> => {
  return contractPostPath<
    '/api/v1/spaces/{spaceId}/link-sharing',
    ProjectLinkSharingConfig
  >('/api/v1/spaces/{spaceId}/link-sharing', { spaceId: projectId }, data);
};

