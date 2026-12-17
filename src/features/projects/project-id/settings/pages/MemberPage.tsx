'use client';

import React, { useState, useMemo, useRef, useSyncExternalStore } from 'react';
import { useParams } from 'next/navigation';
import { ArrowDownAZ, ArrowUpZA, ChevronDown, Search, Users, X } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/shared/components/ui/dropdown-menu';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import { PageLayout, PageContent } from '@/shared/components/layout/PageLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import { Assignee } from '../components/member/Assignee';
import { Item } from '../components/member/Item';
import { Filter } from '../components/member/Filter';
import { AddMemberDialog } from '../components/member/Dialog';
import { useMembers } from '../hooks/use-member';
import type { ProjectMemberItem } from '../types/member.types';
import { cn } from "@/shared/lib/utils";

const EMPTY_SUBSCRIBE = () => () => {};

type SortFieldType = 'name' | 'displayName' | 'email' | 'role' | 'date';

// ── Sort header with A→Z / Z→A dropdown (supports custom labels) ───────────
function SortableHeader({
  label,
  field,
  sortField,
  sortAsc,
  onSort,
  ascLabel = 'A → Z',
  descLabel = 'Z → A',
}: {
  label: string;
  field: SortFieldType;
  sortField: string;
  sortAsc: boolean;
  onSort: (field: SortFieldType, asc: boolean) => void;
  ascLabel?: string;
  descLabel?: string;
}) {
  const active = sortField === field;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          aria-label={`Sort by ${label}`}
          variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-1 text-inherit hover:bg-transparent justify-start inline-flex items-center gap-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring rounded px-1 py-0.5 -mx-1 hover:bg-muted/60 relative before:absolute before:-inset-1 md:before:hidden"
        >
          <span className={cn(active && 'text-foreground font-semibold')}>{label}</span>
          <ChevronDown
            className={cn(
              'size-3 transition-transform shrink-0',
              active ? 'text-foreground' : 'text-muted-foreground/60',
              active && sortAsc && 'rotate-180',
            )}
          />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-44 p-1 text-12 shadow-overlay">
        <DropdownMenuItem
          onClick={() => onSort(field, true)}
          className={cn(
            'flex items-center gap-2 cursor-pointer rounded-md px-2 py-1.5 text-12',
            active && sortAsc && 'bg-muted font-medium',
          )}
        >
          <ArrowDownAZ className="size-3.5 text-muted-foreground shrink-0" />
          <span>{ascLabel}</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => onSort(field, false)}
          className={cn(
            'flex items-center gap-2 cursor-pointer rounded-md px-2 py-1.5 text-12',
            active && !sortAsc && 'bg-muted font-medium',
          )}
        >
          <ArrowUpZA className="size-3.5 text-muted-foreground shrink-0" />
          <span>{descLabel}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────
export default function MemberPage() {
  const { projectId } = useParams() as { projectId: string };
  const { state, actions } = useMembers(projectId);

  const {
    project,
    members,
    filteredMembers,
    pendingInvitations,
    currentUser,
    isOwner,
    isOwnerOrAdmin,
    defaultAssigneeId,
    search,
    roleFilter,
    sortField,
    sortAsc,
    isLoading,
    isError,
    isAdding,
    isRevokingInvitation,
    isTransferringOwnership,
    leadId,
  } = state;

  const {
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
  } = actions;

  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [deletingMember, setDeletingMember] = useState<ProjectMemberItem | null>(null);
  const [transferringMember, setTransferringMember] = useState<ProjectMemberItem | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const existingMemberIds = useMemo(() => {
    return new Set<string>(members.map((m: ProjectMemberItem) => m.userId));
  }, [members]);

  const confirmDelete = () => {
    if (!deletingMember) return;
    removeMember(deletingMember.userId);
    setDeletingMember(null);
  };

  const confirmTransfer = async () => {
    if (!transferringMember) return;
    try {
      await transferOwnership(transferringMember.userId);
    } catch (_err) {
      // Handled by toast in mutation
      return;
    }
    setTransferringMember(null);
  };

  const handleSort = (field: SortFieldType, asc: boolean) => {
    if (sortField !== field) {
      toggleSort(field);
      if (!asc) toggleSort(field);
    } else if (sortAsc !== asc) {
      toggleSort(field);
    }
  };

  const isHydrated = useSyncExternalStore(
    EMPTY_SUBSCRIBE,
    () => true,
    () => false,
  );

  if (!isHydrated || isLoading) {
    return (
      <PageLayout>
        <PageHeader title="Members" icon={Users} />
        <PageContent maxWidth="lg">
          <div className="space-y-6">
            <Skeleton className="h-10 w-full rounded-md motion-reduce:animate-none" />
            <Skeleton className="h-10 w-full rounded-md motion-reduce:animate-none" />
            <Skeleton className="h-64 w-full rounded-md motion-reduce:animate-none" />
          </div>
        </PageContent>
      </PageLayout>
    );
  }

  if (isError || !project) {
    return (
      <PageLayout>
        <PageHeader title="Members" icon={Users} />
        <PageContent maxWidth="lg">
          <WorkspaceErrorState
            title="Unable to load project members"
            description="Could not fetch team members for this project."
          />
        </PageContent>
      </PageLayout>
    );
  }

  return (
    <PageLayout>
      <PageHeader title="Members" icon={Users} />
      <PageContent maxWidth="lg">
        <div className="space-y-6">
          {/* Page Title & Action Toolbar */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-foreground">
                Members
              </h1>
              <p className="mt-1 text-13 text-muted-foreground">
                Invite collaborators, assign roles, and manage access to this project.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {searchOpen || search ? (
                <div className="relative w-56">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground shrink-0" />
                  <Input
                    ref={searchInputRef}
                    placeholder="Search members..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onBlur={() => {
                      if (!search.trim()) setSearchOpen(false);
                    }}
                    className="h-8 pl-8 pr-7 text-12 border-border bg-background focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-md"
                  />
                  <Button variant="ghost"
                    type="button"
                    aria-label="Clear search"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setSearch('');
                      setSearchOpen(false);
                    }}
                    className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-0 hover:bg-transparent absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  >
                    <X className="size-3.5" />
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  aria-label="Search members"
                  onClick={() => {
                    setSearchOpen(true);
                    requestAnimationFrame(() => searchInputRef.current?.focus());
                  }}
                  variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <Search className="size-4" />
                </Button>
              )}

              <Filter currentRole={roleFilter} onSelectRole={setRoleFilter} />

              {isOwnerOrAdmin && (
                <Button
                  size="sm"
                  onClick={() => setAddDialogOpen(true)}
                  className="relative h-8 px-3 text-12 font-medium bg-primary hover:bg-primary-hover text-primary-foreground cursor-pointer rounded-md shadow-none shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 md:before:hidden"
                >
                  Add member
                </Button>
              )}
            </div>
          </div>

          {/* Members Table */}
          <div className="rounded-lg border border-border overflow-hidden bg-background">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-12 border-collapse">
                <thead>
                  <tr className="border-b border-border bg-muted/30 text-muted-foreground select-none">
                    <th className="py-3 px-4 font-medium" aria-sort={sortField === 'name' ? (sortAsc ? 'ascending' : 'descending') : 'none'}>
                      <SortableHeader label="Full name" field="name" sortField={sortField} sortAsc={sortAsc} onSort={handleSort} />
                    </th>
                    <th className="py-3 px-4 font-medium" aria-sort={sortField === 'displayName' ? (sortAsc ? 'ascending' : 'descending') : 'none'}>
                      <SortableHeader label="Display name" field="displayName" sortField={sortField} sortAsc={sortAsc} onSort={handleSort} />
                    </th>
                    <th className="py-3 px-4 font-medium" aria-sort={sortField === 'email' ? (sortAsc ? 'ascending' : 'descending') : 'none'}>
                      <SortableHeader label="Email" field="email" sortField={sortField} sortAsc={sortAsc} onSort={handleSort} />
                    </th>
                    <th className="py-3 px-4 font-medium" aria-sort={sortField === 'role' ? (sortAsc ? 'ascending' : 'descending') : 'none'}>
                      <SortableHeader
                        label="Role"
                        field="role"
                        sortField={sortField}
                        sortAsc={sortAsc}
                        onSort={handleSort}
                        ascLabel="Reviewer → Owner"
                        descLabel="Owner → Reviewer"
                      />
                    </th>
                    <th className="py-3 px-4 font-medium" aria-sort={sortField === 'date' ? (sortAsc ? 'ascending' : 'descending') : 'none'}>
                      <SortableHeader
                        label="Joining date"
                        field="date"
                        sortField={sortField}
                        sortAsc={sortAsc}
                        onSort={handleSort}
                        ascLabel="Old → New"
                        descLabel="New → Old"
                      />
                    </th>
                    <th className="py-3 px-2 w-10 pr-4" />
                  </tr>
                </thead>

                <tbody className="divide-y divide-border">
                  {filteredMembers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-13 text-muted-foreground">
                        {search || roleFilter
                          ? 'No members found matching your search.'
                          : 'No members in this project.'}
                      </td>
                    </tr>
                  ) : (
                    filteredMembers.map((member: ProjectMemberItem) => {
                      const isCurrentUser = currentUser?.id === member.userId;
                      return (
                        <Item
                          key={member.userId}
                          member={member}
                          canManage={isOwnerOrAdmin}
                          isOwner={isOwner}
                          isCurrentUser={isCurrentUser}
                          onUpdateRole={(newRole) => updateRole(member.userId, newRole)}
                          onRemove={() => setDeletingMember(member)}
                          onTransferOwnership={() => setTransferringMember(member)}
                          isLead={leadId === member.userId}
                          onSetLead={() => setLead(member.userId)}
                        />
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pending Invitations */}
          {isOwner && pendingInvitations.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-13 font-medium text-foreground">
                Pending invitations
              </h3>
              <div className="border border-border rounded-lg bg-background divide-y divide-border overflow-hidden">
                {pendingInvitations.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-12"
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <span className="font-medium text-foreground truncate">
                        {inv.email}
                      </span>
                      <span className="capitalize text-11 px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">
                        {inv.role}
                      </span>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isRevokingInvitation}
                      onClick={() => revokeInvitation(inv.id)}
                      className="h-7 px-2.5 text-12 text-muted-foreground hover:text-destructive cursor-pointer shrink-0"
                    >
                      Revoke
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Default Assignee Setting */}
          <Assignee
            members={members}
            defaultAssigneeId={defaultAssigneeId}
            onSelect={setDefaultAssignee}
            disabled={!isOwnerOrAdmin}
          />
        </div>
      </PageContent>

      {/* Add Member Dialog */}
      {addDialogOpen && (
        <AddMemberDialog
          open={addDialogOpen}
          onOpenChange={setAddDialogOpen}
          existingMemberIds={existingMemberIds}
          onAdd={addMembers}
          isLoading={isAdding}
        />
      )}

      {/* Remove Member Confirmation Modal */}
      {Boolean(deletingMember) && (
        <ConfirmDeleteDialog
          open={Boolean(deletingMember)}
          onOpenChange={(open) => !open && setDeletingMember(null)}
          onConfirm={confirmDelete}
          title="Remove member"
          description={`Are you sure you want to remove ${deletingMember?.user.name || 'this member'} from the project? They will lose access to all project resources.`}
          confirmLabel="Remove member"
          cancelLabel="Cancel"
        />
      )}

      {/* Transfer Ownership Confirmation Modal */}
      {Boolean(transferringMember) && (
        <ConfirmDeleteDialog
          open={Boolean(transferringMember)}
          onOpenChange={(open) => !open && setTransferringMember(null)}
          onConfirm={confirmTransfer}
          title="Add project owner"
          description={`Add ${transferringMember?.user.name || 'this member'} as a project owner? Existing owners will keep their access.`}
          confirmLabel="Make owner"
          cancelLabel="Cancel"
          isLoading={isTransferringOwnership}
        />
      )}
    </PageLayout>
  );
}
