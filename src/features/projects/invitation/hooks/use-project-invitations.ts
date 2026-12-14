import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  fetchMyInvitations,
  acceptProjectInvitation,
  declineProjectInvitation,
  joinProjectByCode,
  fetchProjectInvitations,
  createProjectInvitation,
  revokeProjectInvitation,
  fetchProjectLinkSharing,
  toggleProjectLinkSharing,
  type ProjectLinkSharingConfig,
  invitationKeys,
} from '../services/invitation.service';
import type {
  CreateInvitationInput,
  JoinByCodeInput,
} from '../types/invitation.types';
import { getErrorMessage } from '@/shared/lib/utils';

/**
 * Hook to retrieve incoming project invitations for the current logged-in user.
 */
export function useMyProjectInvitations() {
  return useQuery({
    queryKey: invitationKeys.myInvitations,
    queryFn: ({ signal }) => fetchMyInvitations(signal),
    staleTime: 2 * 60_000,
    refetchOnWindowFocus: false,
  });
}

/**
 * Hook to accept an invitation.
 */
export function useAcceptProjectInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (invitationId: string) => acceptProjectInvitation(invitationId),
    onSuccess: (data) => {
      toast.success('Joined project');
      queryClient.invalidateQueries({ queryKey: invitationKeys.myInvitations });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['projects-header'] });
      if (data?.projectId) {
        queryClient.invalidateQueries({ queryKey: ['project', data.projectId] });
        queryClient.invalidateQueries({ queryKey: ['project-members', data.projectId] });
        queryClient.invalidateQueries({ queryKey: ['project-overview', data.projectId] });
      }
    },
    onError: (err) => {
      toast.error(getErrorMessage(err) || 'Failed to accept invitation');
    },
  });
}

/**
 * Hook to decline an invitation.
 */
export function useDeclineProjectInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (invitationId: string) => declineProjectInvitation(invitationId),
    onSuccess: () => {
      toast.info('Invitation declined');
      queryClient.invalidateQueries({ queryKey: invitationKeys.myInvitations });
    },
    onError: (err) => {
      toast.error(getErrorMessage(err) || 'Failed to decline invitation');
    },
  });
}

/**
 * Hook to join a project with an invite code or identifier.
 */
export function useJoinProjectByCode() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: JoinByCodeInput) => joinProjectByCode(data),
    onSuccess: (data) => {
      toast.success('Joined project');
      queryClient.invalidateQueries({ queryKey: invitationKeys.myInvitations });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['projects-header'] });
      if (data?.projectId) {
        queryClient.invalidateQueries({ queryKey: ['project', data.projectId] });
        queryClient.invalidateQueries({ queryKey: ['project-members', data.projectId] });
        queryClient.invalidateQueries({ queryKey: ['project-overview', data.projectId] });
      }
    },
    onError: (err) => {
      toast.error(getErrorMessage(err) || 'Failed to join project');
    },
  });
}

/**
 * Hook to get invitations of a specific project (owner view).
 */
export function useProjectInvitations(projectId?: string) {
  return useQuery({
    queryKey: projectId ? invitationKeys.projectInvitations(projectId) : ['project-invitations', 'none'],
    queryFn: ({ signal }) => fetchProjectInvitations(projectId!, signal),
    enabled: Boolean(projectId),
  });
}

/**
 * Hook to create/send a new invitation for a project.
 */
export function useCreateProjectInvitation(projectId?: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateInvitationInput) => {
      if (!projectId) throw new Error('Project ID is required');
      return createProjectInvitation(projectId, data);
    },
    onSuccess: () => {
      toast.success('Invitation sent');
      if (projectId) {
        queryClient.invalidateQueries({
          queryKey: invitationKeys.projectInvitations(projectId),
        });
      }
    },
    onError: (err) => {
      toast.error(getErrorMessage(err) || 'Failed to send invitation');
    },
  });
}

/**
 * Hook to revoke an outgoing invitation.
 */
export function useRevokeProjectInvitation(projectId?: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (invitationId: string) => {
      if (!projectId) throw new Error('Project ID is required');
      return revokeProjectInvitation(projectId, invitationId);
    },
    onSuccess: () => {
      toast.success('Invitation revoked');
      if (projectId) {
        queryClient.invalidateQueries({
          queryKey: invitationKeys.projectInvitations(projectId),
        });
      }
    },
    onError: (err) => {
      toast.error(getErrorMessage(err) || 'Failed to revoke invitation');
    },
  });
}

/**
 * Hook to manage project link sharing.
 */
export function useProjectLinkSharing(projectId?: string) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['project-link-sharing', projectId],
    queryFn: ({ signal }) => fetchProjectLinkSharing(projectId!, signal),
    enabled: Boolean(projectId),
  });

  const toggleMutation = useMutation({
    mutationFn: (data: { enabled: boolean; regenerate?: boolean }) => {
      if (!projectId) throw new Error('Project ID is required');
      return toggleProjectLinkSharing(projectId, data);
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['project-link-sharing', projectId], updated);
      queryClient.invalidateQueries({
        queryKey: ['project-link-sharing', projectId],
      });
      toast.success(
        updated.enabled
          ? 'Link sharing activated'
          : 'Link sharing turned off',
      );
    },
    onError: (err) => {
      toast.error(getErrorMessage(err) || 'Failed to update link sharing');
    },
  });

  return {
    data: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    toggleMutation,
  };
}

