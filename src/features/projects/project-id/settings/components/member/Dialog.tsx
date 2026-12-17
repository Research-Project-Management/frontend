'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Search, Loader2, Check, X } from 'lucide-react';
import { Avatar, AvatarImage, AvatarFallback } from '@/shared/components/ui/avatar';
import { Button } from '@/shared/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/components/ui/dialog';
import { Input } from '@/shared/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select';
import { cn } from "@/shared/lib/utils";
import { apiGet } from "@/shared/lib/api";
import type { ProjectRole } from '../../types/member.types';

interface CandidateUser {
  id: string;
  name: string;
  email: string;
  avatar?: string | null;
}

interface AddMemberDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspace?: unknown;
  existingMemberIds: Set<string>;
  onAdd: (emails: string[], role: ProjectRole) => Promise<void>;
  isLoading?: boolean;
}

export function AddMemberDialog({
  open,
  onOpenChange,
  existingMemberIds,
  onAdd,
  isLoading,
}: AddMemberDialogProps) {
  const [search, setSearch] = useState('');
  const [selectedRole, setSelectedRole] = useState<ProjectRole>('contributor');
  const [selectedUsersMap, setSelectedUsersMap] = useState<Record<string, CandidateUser>>({});
  const [searchedUsers, setSearchedUsers] = useState<CandidateUser[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const selectedUserIds = React.useMemo(
    () => Object.keys(selectedUsersMap),
    [selectedUsersMap],
  );

  // Reset states on dialog close/open
  useEffect(() => {
    if (!open) {
      abortControllerRef.current?.abort();
      setSearch('');
      setSelectedUsersMap({});
      setSearchedUsers([]);
      setIsSearching(false);
    }
  }, [open]);

  // Asynchronous user search against /api/v1/users/search
  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed.length < 2) {
      abortControllerRef.current?.abort();
      setSearchedUsers([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(async () => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      try {
        const queryParams = new URLSearchParams({ query: trimmed });
        const res = await apiGet<CandidateUser[] | { users?: CandidateUser[] }>(
          `/api/v1/users/search?${queryParams.toString()}`,
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        const rawUsers = Array.isArray(res) ? res : res?.users || [];
        const mapped: CandidateUser[] = rawUsers.map((u: Partial<CandidateUser>) => ({
          id: u.id || '',
          name: u.name || 'User',
          email: u.email || '',
          avatar: u.avatar || null,
        }));
        setSearchedUsers(mapped);
      } catch (err: unknown) {
        // Ignore request cancellations or clear stale results on failed lookup
        if (err instanceof Error && err.name === 'AbortError') return;
        setSearchedUsers([]);
      } finally {
        if (!controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    }, 300);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      abortControllerRef.current?.abort();
    };
  }, [search]);

  const displayedUsers = React.useMemo(() => {
    if (search.trim().length >= 2) {
      return searchedUsers.filter((u) => !existingMemberIds.has(u.id));
    }
    return [];
  }, [search, searchedUsers, existingMemberIds]);

  const toggleUser = (user: CandidateUser) => {
    setSelectedUsersMap((prev) => {
      if (prev[user.id]) {
        const next = { ...prev };
        delete next[user.id];
        return next;
      }
      return { ...prev, [user.id]: user };
    });
  };

  const handleConfirm = async () => {
    const selectedUsers = Object.values(selectedUsersMap);
    if (selectedUsers.length === 0) return;
    const selectedEmails = selectedUsers
      .map((u) => u.email)
      .filter((email): email is string => Boolean(email));
    if (selectedEmails.length === 0) return;
    await onAdd(selectedEmails, selectedRole);
    setSearch('');
    setSearchedUsers([]);
    setSelectedUsersMap({});
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px] rounded-lg border border-border p-5 gap-4 overflow-hidden bg-background shadow-raised-200">
        <DialogHeader className="space-y-0">
          <DialogTitle className="text-16 font-semibold text-foreground leading-snug">
            Invite members
          </DialogTitle>
          <DialogDescription className="sr-only">
            Search users by name or email to invite to this project.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground shrink-0" />
              <Input
                type="text"
                name="member-search-query"
                autoComplete="off"
                spellCheck={false}
                placeholder="Search by name or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 pr-7 h-8 text-12 border-border focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
              {search && (
                <Button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearch('')}
                  variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  <X className="size-3.5 shrink-0" />
                </Button>
              )}
            </div>

            <Select
              value={selectedRole}
              onValueChange={(val) => setSelectedRole(val as ProjectRole)}
            >
              <SelectTrigger className="w-32 h-8 text-12 border-border focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="shadow-overlay">
                <SelectItem value="coordinator" className="text-12">
                  Coordinator
                </SelectItem>
                <SelectItem value="contributor" className="text-12">
                  Contributor
                </SelectItem>
                <SelectItem value="reviewer" className="text-12">
                  Reviewer
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {!isLoading && (displayedUsers.length > 0 || search.trim().length >= 2) && (
            <div className="max-h-[220px] overflow-y-auto">
              {displayedUsers.length === 0 ? (
                <p className="py-1.5 text-12 text-muted-foreground">
                  {isSearching
                    ? 'Searching...'
                    : searchedUsers.length > 0
                      ? 'All matching users are already members of this project.'
                      : `No users found matching "${search}".`}
                </p>
              ) : (
                <div className="space-y-0.5">
                {displayedUsers.map((u) => {
                  const isSelected = Boolean(selectedUsersMap[u.id]);

                  return (
                    <Button variant="ghost"
                      key={u.id}
                      type="button"
                      onClick={() => toggleUser(u)}
                      className={cn(
                        'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2.5', 'relative w-full flex items-center justify-between px-2.5 py-2 rounded-md transition-colors cursor-pointer text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 md:before:hidden',
                        isSelected ? 'bg-muted/70 font-medium' : 'hover:bg-muted/40'
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={cn(
                            'size-4 rounded border flex items-center justify-center transition-colors shrink-0',
                            isSelected
                              ? 'bg-primary border-primary text-primary-foreground'
                              : 'border-muted-foreground/40'
                          )}
                        >
                          {isSelected && <Check className="size-3 stroke-[1.75] shrink-0" />}
                        </div>

                        <Avatar className="size-7 rounded-full border border-border shrink-0">
                          {u.avatar && (
                            <AvatarImage src={u.avatar} className="object-cover" />
                          )}
                          <AvatarFallback className="text-11 bg-muted font-medium">
                            {(u.name || 'U').charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>

                        <div className="min-w-0">
                          <p className="text-12 font-medium text-foreground truncate">
                            {u.name || 'Unknown'}
                          </p>
                          <p className="text-11 text-muted-foreground truncate">
                            {u.email || ''}
                          </p>
                        </div>
                      </div>
                    </Button>
                  );
                })}
              </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="flex items-center justify-end gap-2 pt-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="relative h-8 text-12 font-medium px-3 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 md:before:hidden"
          >
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={handleConfirm}
            disabled={selectedUserIds.length === 0 || isLoading}
            className="relative h-8 text-12 font-medium px-4 bg-primary hover:bg-primary-hover text-primary-foreground cursor-pointer shadow-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 md:before:hidden"
          >
            {isLoading && <Loader2 className="mr-1.5 size-3 animate-spin motion-reduce:animate-none shrink-0" />}
            <span>Invite</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
