import { apiGet, apiPost, apiDelete } from '@/shared/lib/api';
import type {
  ProjectInvitation,
  CreateInvitationInput,
  JoinByCodeInput,
} from '../types/invitation.types';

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
export const fetchMyInvitations = async (signal?: AbortSignal) => {
  return apiGet<ProjectInvitation[]>('/api/v1/projects/invitations/me', { signal });
};

/**
 * Accept an incoming project invitation.
 */
export const acceptProjectInvitation = async (invitationId: string) => {
  return apiPost<{ message: string; projectId: string }>(
    `/api/v1/projects/invitations/${invitationId}/accept`,
    {},
  );
};

/**
 * Decline an incoming project invitation.
 */
export const declineProjectInvitation = async (invitationId: string) => {
  return apiPost<{ message: string }>(
    `/api/v1/projects/invitations/${invitationId}/decline`,
    {},
  );
};

/**
 * Join a project via invite code, token, or project identifier.
 */
export const joinProjectByCode = async (data: JoinByCodeInput) => {
  return apiPost<{ message: string; projectId: string }>(
    '/api/v1/projects/invitations/join',
    data,
  );
};

/**
 * Fetch invitations for a specific project (owner view).
 */
export const fetchProjectInvitations = async (
  projectId: string,
  signal?: AbortSignal,
) => {
  return apiGet<ProjectInvitation[]>(`/api/v1/projects/${projectId}/invitations`, {
    signal,
  });
};

/**
 * Invite someone to a project.
 */
export const createProjectInvitation = async (
  projectId: string,
  data: CreateInvitationInput,
) => {
  return apiPost<{ message: string; invitation: ProjectInvitation; token: string }>(
    `/api/v1/projects/${projectId}/invitations`,
    data,
  );
};

/**
 * Revoke an outgoing invitation.
 */
export const revokeProjectInvitation = async (
  projectId: string,
  invitationId: string,
) => {
  return apiDelete<{ message: string }>(
    `/api/v1/projects/${projectId}/invitations/${invitationId}`,
  );
};

// ── Link Sharing API (Overleaf Parity) ────────────────────────────────────────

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
) => {
  return apiGet<ProjectLinkSharingConfig>(
    `/api/v1/projects/${projectId}/link-sharing`,
    { signal },
  );
};

/**
 * Enable/disable or regenerate link sharing for a project.
 */
export const toggleProjectLinkSharing = async (
  projectId: string,
  data: { enabled: boolean; regenerate?: boolean },
) => {
  return apiPost<ProjectLinkSharingConfig>(
    `/api/v1/projects/${projectId}/link-sharing`,
    data,
  );
};

