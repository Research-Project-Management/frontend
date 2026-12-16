'use client';

import { useState, useMemo, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  useProjectDetails,
  useUpdateProjectMemberRole,
  useRemoveProjectMember,
  useUpdateProject,
  useTransferProjectOwnership,
  useSetProjectLead,
  type UpdateProjectVariables,
} from '@/features/projects/shell/hooks/use-project';
import {
  useProjectInvitations,
  useRevokeProjectInvitation,
} from '@/features/projects/invitation/hooks/use-project-invitations';
import {
  createProjectInvitation,
  invitationKeys,
} from '@/features/projects/invitation/services/invitation.service';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { getErrorMessage } from "@/shared/lib/utils";
import type { ProjectMemberItem, ProjectRole } from '../types/member.types';
import {
  normalizeProjectMembers,
  filterAndSortProjectMembers,
  type ProjectMemberSortField,
} from '../utils/member.util';

export function useMembers(projectId: string) {
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const [isInviting, setIsInviting] = useState(false);

  const {
    project,
    yourRole,
    permissions,
    isLoading: isProjectLoading,
    isError,
  } = useProjectDetails(projectId);

  // Mutations
  const updateRoleMutation = useUpdateProjectMemberRole();
  const removeMutation = useRemoveProjectMember();
  const updateProjectMutation = useUpdateProject();
  const transferOwnershipMutation = useTransferProjectOwnership();
  const setLeadMutation = useSetProjectLead();
  const revokeInvitationMutation = useRevokeProjectInvitation(projectId);

  // Search & Filter state
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string | null>(null);
  const [sortField, setSortField] = useState<ProjectMemberSortField>('name');
  const [sortAsc, setSortAsc] = useState(true);

  // Normalize project members
  const members: ProjectMemberItem[] = useMemo(() => {
    if (!project?.members) return [];
    return normalizeProjectMembers(project.members as Array<Record<string, unknown>>, project.createdAt);
  }, [project]);

  // Project settings (default assignee)
  const projectSettings = useMemo(() => {
    return (project?.settings as Record<string, unknown> | undefined) || {};
  }, [project]);

  const defaultAssigneeId = (projectSettings.defaultAssigneeId as string | undefined) || null;
  const defaultAssigneeMember = useMemo(() => {
    return members.find((m) => m.userId === defaultAssigneeId) || null;
  }, [members, defaultAssigneeId]);

  const setDefaultAssignee = useCallback(
    (userId: string | null) => {
      const merged = {
        ...projectSettings,
        defaultAssigneeId: userId,
      };
      updateProjectMutation.mutate(
        { projectId, settings: merged } as UpdateProjectVariables,
        {
          onSuccess: () => {
            toast.success(
              userId ? 'Default assignee updated' : 'Default assignee cleared',
              { id: 'settings-member' },
            );
          },
          onError: (err: unknown) => {
            toast.error(getErrorMessage(err) || 'Failed to update default assignee', {
              id: 'settings-member',
            });
          },
        },
      );
    },
    [projectId, projectSettings, updateProjectMutation],
  );

  const addMembers = useCallback(
    async (emails: string[], role: ProjectRole | string = 'contributor') => {
      setIsInviting(true);
      let succeededCount = 0;
      let firstError: unknown = null;
      try {
        const results = await Promise.allSettled(
          emails.map((email) =>
            createProjectInvitation(projectId, {
              email,
              role: role as ProjectRole,
            }),
          ),
        );
        for (const res of results) {
          if (res.status === 'fulfilled') {
            succeededCount += 1;
          } else if (!firstError) {
            firstError = res.reason;
          }
        }
        if (succeededCount === emails.length) {
          toast.success(
            emails.length > 1 ? 'Invitations sent' : 'Invitation sent',
            { id: 'settings-member' },
          );
        } else if (succeededCount > 0) {
          toast.warning(
            `Sent ${succeededCount} of ${emails.length} invitations: ${getErrorMessage(firstError) || 'Some invitations failed'}`,
            { id: 'settings-member' },
          );
        } else {
          toast.error(getErrorMessage(firstError) || 'Failed to send invitation', {
            id: 'settings-member',
          });
        }
      } finally {
        if (succeededCount > 0) {
          await queryClient.invalidateQueries({
            queryKey: invitationKeys.projectInvitations(projectId),
          });
        }
        setIsInviting(false);
      }
    },
    [projectId, queryClient],
  );

  const updateRole = useCallback(
    (userId: string, role: string) => {
      updateRoleMutation.mutate(
        { projectId, userId, role, newRole: role },
        {
          onSuccess: () => toast.success('Role updated', { id: 'settings-member' }),
          onError: (err: unknown) =>
            toast.error(getErrorMessage(err) || 'Failed to update role', {
              id: 'settings-member',
            }),
        },
      );
    },
    [projectId, updateRoleMutation],
  );

  const removeMember = useCallback(
    (userId: string) => {
      removeMutation.mutate(
        { projectId, userId },
        {
          onSuccess: () => toast.success('Member removed', { id: 'settings-member' }),
          onError: (err: unknown) =>
            toast.error(getErrorMessage(err) || 'Failed to remove member', {
              id: 'settings-member',
            }),
        },
      );
    },
    [projectId, removeMutation],
  );

  const transferOwnership = useCallback(
    async (newOwnerId: string) => {
      await transferOwnershipMutation.mutateAsync({ projectId, newOwnerId });
    },
    [projectId, transferOwnershipMutation],
  );

  const setLead = useCallback(
    (leadUserId: string) => {
      setLeadMutation.mutate({ projectId, leadUserId });
    },
    [projectId, setLeadMutation],
  );

  // Filter and sort members
  const filteredMembers = useMemo(() => {
    return filterAndSortProjectMembers(members, {
      search,
      roleFilter,
      sortField,
      sortAsc,
    });
  }, [members, search, roleFilter, sortField, sortAsc]);

  const toggleSort = useCallback((field: typeof sortField) => {
    setSortField((currentField) => {
      if (currentField === field) {
        setSortAsc((prev) => !prev);
        return currentField;
      } else {
        setSortAsc(true);
        return field;
      }
    });
  }, []);

  // Permissions derived authoritatively from server (SSOT & Zero-Trust)
  const isOwner = useMemo(() => {
    if (yourRole) return yourRole === 'owner';
    if (permissions) return permissions.canManageMembers;
    if (project?.yourRole) return project.yourRole === 'owner';
    return Boolean(project?.permissions?.canManageMembers);
  }, [yourRole, permissions, project]);

  const { data: projectInvitations = [] } = useProjectInvitations(
    isOwner ? projectId : undefined,
  );
  const pendingInvitations = useMemo(
    () => projectInvitations.filter((inv) => inv.status === 'pending'),
    [projectInvitations],
  );

  const revokeInvitation = useCallback(
    (invitationId: string) => {
      revokeInvitationMutation.mutate(invitationId);
    },
    [revokeInvitationMutation],
  );

  return {
    state: {
      project,
      members,
      filteredMembers,
      pendingInvitations,
      currentUser,
      isOwner,
      isOwnerOrAdmin: isOwner,
      defaultAssigneeId,
      defaultAssigneeMember,
      search,
      roleFilter,
      sortField,
      sortAsc,
      isLoading: isProjectLoading,
      isError,
      isAdding: isInviting,
      isUpdatingRole: updateRoleMutation.isPending,
      isRemoving: removeMutation.isPending,
      isRevokingInvitation: revokeInvitationMutation.isPending,
      isTransferringOwnership: transferOwnershipMutation.isPending,
      isSettingLead: setLeadMutation.isPending,
      leadId: project?.lead?.id ?? null,
    },
    actions: {
      setDefaultAssignee,
      addMembers,
      updateRole,
      removeMember,
      revokeInvitation,
      transferOwnership,
      setLead,
      setSearch,
      setRoleFilter,
      toggleSort,
    },
  };
}
