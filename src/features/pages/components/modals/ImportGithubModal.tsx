'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ExternalLink,
  FolderGit2,
  GitBranch,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { cn } from '@/shared/lib/utils';
import { pageKeys } from '@/features/pages/hooks/use-page';
import { PageService } from '@/features/pages/services/page.service';
import { buildPageEditorHref } from '@/features/pages/utils/page-url';
import { integrationService } from '@/features/settings/services/integration.service';
import type {
  IntegrationStatusItem,
  RemoteCollection,
} from '@/features/settings/types/integration.types';

interface ImportGithubModalProps {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  spaceId: string;
}

function splitRepoName(fullName: string): { owner: string | null; name: string } {
  const slashIdx = fullName.indexOf('/');
  if (slashIdx <= 0) return { owner: null, name: fullName };
  return {
    owner: fullName.slice(0, slashIdx + 1),
    name: fullName.slice(slashIdx + 1),
  };
}

export function ImportGithubModal({
  isOpen,
  setIsOpen,
  spaceId,
}: ImportGithubModalProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const oauthTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRepo, setSelectedRepo] = useState<string | null>(null);
  const [userSelectedBranch, setUserSelectedBranch] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);

  const clearOauthTimer = () => {
    if (oauthTimerRef.current) {
      clearInterval(oauthTimerRef.current);
      oauthTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (oauthTimerRef.current) {
        clearInterval(oauthTimerRef.current);
        oauthTimerRef.current = null;
      }
    };
  }, []);

  const {
    data: statuses = [],
    isLoading: isStatusLoading,
    refetch: refetchStatus,
  } = useQuery<IntegrationStatusItem[]>({
    queryKey: ['github-integration-status'],
    queryFn: () => integrationService.getStatuses(),
    enabled: isOpen,
    staleTime: 10_000,
  });

  const githubStatus = useMemo(
    () =>
      Array.isArray(statuses)
        ? statuses.find(
            (s) => s.provider === 'github' && s.status === 'connected' && !s.needsReconnect,
          )
        : undefined,
    [statuses],
  );
  const isConnected = Boolean(githubStatus);

  const {
    data: repos = [],
    isLoading: isReposLoading,
    refetch: refetchRepos,
  } = useQuery<RemoteCollection[]>({
    queryKey: ['github-repos'],
    queryFn: () => integrationService.listGithubRepos(),
    enabled: isOpen && isConnected,
    staleTime: 60_000,
  });

  const { data: branches = [], isLoading: isBranchesLoading } = useQuery<string[]>({
    queryKey: ['github-branches', selectedRepo],
    queryFn: () => (selectedRepo ? integrationService.listGithubBranches(selectedRepo) : []),
    enabled: isOpen && Boolean(selectedRepo),
    staleTime: 60_000,
  });

  const effectiveBranch = useMemo(() => {
    if (userSelectedBranch && branches.includes(userSelectedBranch)) {
      return userSelectedBranch;
    }
    if (branches.includes('main')) return 'main';
    if (branches.includes('master')) return 'master';
    return branches[0] ?? 'main';
  }, [branches, userSelectedBranch]);

  const filteredRepos = useMemo(() => {
    if (!searchQuery.trim()) return repos;
    const q = searchQuery.toLowerCase().trim();
    return repos.filter((r) => r.name.toLowerCase().includes(q));
  }, [repos, searchQuery]);

  const handleConnect = async () => {
    setIsConnecting(true);
    try {
      const { authUrl } = await integrationService.getAuthUrl('github');
      const popup = window.open(
        authUrl,
        'github-oauth',
        'width=600,height=750,menubar=no,toolbar=no',
      );
      if (!popup) {
        setIsConnecting(false);
        toast.error('Popup was blocked. Please allow popups for this site and try again.');
        return;
      }

      clearOauthTimer();
      oauthTimerRef.current = setInterval(() => {
        if (popup.closed) {
          clearOauthTimer();
          setIsConnecting(false);
          void refetchStatus();
          void refetchRepos();
        }
      }, 1000);
    } catch (_err) {
      // OAuth popup failure is surfaced via toast notification
      setIsConnecting(false);
      toast.error('Failed to initiate GitHub OAuth authorization.');
    }
  };

  const handleImport = async () => {
    if (!selectedRepo) return;

    const targetSpaceId = spaceId?.trim();
    if (!targetSpaceId) {
      toast.error('A workspace must be selected before importing a GitHub repository.');
      return;
    }

    setIsImporting(true);
    const toastId = toast.loading(
      `Cloning and importing ${selectedRepo} on branch ${effectiveBranch}...`,
    );

    try {
      const res = await PageService.importGithubRepo({
        spaceId: targetSpaceId,
        repoFullName: selectedRepo,
        branch: effectiveBranch,
      });

      await queryClient.invalidateQueries({ queryKey: pageKeys.all });
      toast.success(`Imported ${selectedRepo}`, { id: toastId });
      setIsOpen(false);
      setSelectedRepo(null);
      setUserSelectedBranch(null);

      const targetPageId = res?.pageId || res?.rootDocId;
      if (targetPageId) {
        const resolvedSpaceId = res.spaceId || spaceId;
        const isPersonal =
          res.isPersonal ?? (!resolvedSpaceId || resolvedSpaceId === 'personal');
        const fileId =
          res?.rootDocId && res.rootDocId !== targetPageId ? res.rootDocId : undefined;
        router.push(
          buildPageEditorHref(targetPageId, {
            spaceKind: isPersonal ? 'personal' : 'project',
            spaceId: isPersonal ? null : resolvedSpaceId,
            ...(fileId ? { fileId } : {}),
          }),
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'GitHub import failed', {
        id: toastId,
      });
    } finally {
      setIsImporting(false);
    }
  };

  const handleOpenChange = (next: boolean) => {
    if (isImporting) return;
    if (!next) {
      clearOauthTimer();
      setIsConnecting(false);
      setSearchQuery('');
      setSelectedRepo(null);
      setUserSelectedBranch(null);
    }
    setIsOpen(next);
  };

  const showPicker = !isStatusLoading && isConnected;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={handleOpenChange}
    >
      <DialogContent
        showCloseButton={false}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => {
          if (isImporting) e.preventDefault();
        }}
        className="sm:max-w-[520px] max-h-[85dvh] p-0 gap-0 flex flex-col overflow-hidden bg-background border border-border shadow-raised-200 rounded-md"
      >
        <DialogTitle className="sr-only">Import GitHub repository</DialogTitle>
        <DialogDescription className="sr-only">
          Select and import a GitHub repository into this workspace.
        </DialogDescription>

        {showPicker ? (
          <>
            <div className="h-11 px-3.5 flex items-center gap-2.5 shrink-0">
              <Search className="size-4 text-muted-foreground shrink-0" strokeWidth={1.5} />
              <Input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Import GitHub repository..."
                aria-label="Filter GitHub repositories"
                className="rounded-none border-0 px-0 py-0 shadow-none focus-visible:ring-0 w-auto flex-1 min-w-0 h-full bg-transparent text-13 text-foreground placeholder:text-muted-foreground outline-none border-none"
              />
              <Button variant="ghost" size="icon"
                type="button"
                disabled={isImporting}
                onClick={() => setIsOpen(false)}
                aria-label="Close"
                className="p-0 size-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                <X className="size-4 shrink-0" strokeWidth={1.5} />
              </Button>
            </div>

            <div
              role="listbox"
              aria-label="GitHub repositories"
              className="flex-1 min-h-0 max-h-72 overflow-y-auto p-1.5 space-y-0.5"
            >
              {isReposLoading ? (
                <div className="p-1.5 space-y-1">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="h-8 flex items-center px-2">
                      <Skeleton className="h-3.5 w-48 rounded-sm" />
                    </div>
                  ))}
                </div>
              ) : filteredRepos.length === 0 ? (
                <div className="py-10 text-center text-12 text-muted-foreground">
                  No repositories found
                </div>
              ) : (
                filteredRepos.map((repo) => {
                  const isSelected = selectedRepo === repo.name;
                  const { owner, name } = splitRepoName(repo.name);
                  return (
                    <div
                      key={repo.id}
                      role="option"
                      tabIndex={0}
                      aria-selected={isSelected}
                      onClick={() => {
                        setSelectedRepo(isSelected ? null : repo.name);
                        setUserSelectedBranch(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedRepo(isSelected ? null : repo.name);
                          setUserSelectedBranch(null);
                        }
                      }}
                      className={cn(
                        'w-full h-8 px-2.5 rounded-md text-13 flex items-center justify-start gap-2.5 text-left transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring select-none',
                        isSelected
                          ? 'bg-primary/10 text-foreground'
                          : 'hover:bg-muted text-foreground',
                      )}
                    >
                      <Checkbox
                        checked={isSelected}
                        tabIndex={-1}
                        aria-hidden="true"
                        className="size-3.5 border-border data-[state=checked]:border-primary pointer-events-none shrink-0"
                      />
                      <span className="truncate font-mono text-12">
                        {owner && <span className="text-muted-foreground">{owner}</span>}
                        <span className={cn(isSelected ? 'font-semibold' : 'font-medium')}>
                          {name}
                        </span>
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 shrink-0 bg-background">
              <div className="min-w-0 flex items-center">
                {selectedRepo ? (
                  isBranchesLoading ? (
                    <Skeleton className="h-8 w-36 rounded-md" />
                  ) : branches.length === 0 ? (
                    <span className="text-12 text-muted-foreground truncate">
                      No branches available
                    </span>
                  ) : (
                    <Select value={effectiveBranch} onValueChange={setUserSelectedBranch}>
                      <SelectTrigger
                        aria-label="Target branch"
                        size="sm"
                        className="h-8 w-auto min-w-[140px] max-w-[220px] font-mono text-12 bg-background border-border rounded-md cursor-pointer gap-1.5"
                      >
                        <GitBranch
                          className="size-3.5 text-muted-foreground shrink-0"
                          strokeWidth={1.5}
                        />
                        <SelectValue placeholder="Branch" />
                      </SelectTrigger>
                      <SelectContent
                        position="popper"
                        className="max-h-60 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                      >
                        {branches.map((branch) => (
                          <SelectItem
                            key={branch}
                            value={branch}
                            className="font-mono text-12 rounded-md py-1.5 px-2"
                          >
                            {branch}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )
                ) : null}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isImporting}
                  onClick={() => setIsOpen(false)}
                  className="h-8 px-3 text-13 font-medium rounded-md cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={
                    !selectedRepo ||
                    isBranchesLoading ||
                    branches.length === 0 ||
                    isImporting
                  }
                  onClick={handleImport}
                  className="h-8 px-3 text-13 font-medium rounded-md shadow-none cursor-pointer gap-1.5"
                >
                  {isImporting && (
                    <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                  )}
                  <span>{isImporting ? 'Importing...' : 'Import'}</span>
                </Button>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="h-11 px-4 flex items-center justify-between gap-2 shrink-0">
              <span className="text-14 font-semibold text-foreground tracking-tight">
                Import GitHub repository
              </span>
              <Button variant="ghost" size="icon"
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close"
                className="p-0 size-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
              >
                <X className="size-4 shrink-0" strokeWidth={1.5} />
              </Button>
            </div>

            <div className="p-6">
              {isStatusLoading ? (
                <div className="flex flex-col items-center justify-center h-40 gap-2 text-muted-foreground">
                  <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
                  <span className="text-12">Checking GitHub connection...</span>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center text-center gap-3 py-4">
                  <div className="size-10 rounded-full bg-muted flex items-center justify-center text-foreground">
                    <FolderGit2 className="size-4" strokeWidth={1.5} />
                  </div>
                  <div className="space-y-1 max-w-xs">
                    <h4 className="text-13 font-medium text-foreground">Connect GitHub</h4>
                    <p className="text-12 text-muted-foreground leading-relaxed">
                      Authorize your GitHub account to browse and import LaTeX repositories.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={isConnecting}
                    onClick={handleConnect}
                    className="h-8 px-3 text-13 font-medium rounded-md shadow-none cursor-pointer gap-1.5"
                  >
                    {isConnecting ? (
                      <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                    ) : (
                      <ExternalLink className="size-3.5" strokeWidth={1.5} />
                    )}
                    <span>
                      {isConnecting ? 'Waiting for authorization...' : 'Connect GitHub'}
                    </span>
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default ImportGithubModal;
