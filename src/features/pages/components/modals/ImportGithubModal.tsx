'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  GitBranch,
  FolderGit2,
  Search,
  Loader2,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/shared/components/ui/dialog';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { cn } from '@/shared/lib/utils';
import { PageService } from '@/features/pages/services/page.service';
import { integrationService } from '@/features/settings/services/integration.service';
import type { IntegrationStatusItem, RemoteCollection } from '@/features/settings/types/integration.types';
import { pageKeys } from '@/features/pages/hooks/use-page';
import { buildPageEditorHref } from '@/features/pages/utils/page-url';

interface ImportGithubModalProps {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  spaceId: string;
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
  const [selectedBranch, setSelectedBranch] = useState<string>('main');
  const [isImporting, setIsImporting] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);

  useEffect(() => {
    return () => {
      if (oauthTimerRef.current) {
        clearInterval(oauthTimerRef.current);
        oauthTimerRef.current = null;
      }
    };
  }, []);

  // 1. Fetch connection status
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
  const accountName = githubStatus?.accountName;

  // 2. Fetch repos if connected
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

  // 3. Fetch branches when repo is selected
  const { data: branches = [], isLoading: isBranchesLoading } = useQuery<string[]>({
    queryKey: ['github-branches', selectedRepo],
    queryFn: () => (selectedRepo ? integrationService.listGithubBranches(selectedRepo) : []),
    enabled: isOpen && Boolean(selectedRepo),
    staleTime: 60_000,
  });

  useEffect(() => {
    if (branches.length > 0) {
      if (branches.includes('main')) setSelectedBranch('main');
      else if (branches.includes('master')) setSelectedBranch('master');
      else setSelectedBranch(branches[0]);
    }
  }, [branches]);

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

      if (oauthTimerRef.current) {
        clearInterval(oauthTimerRef.current);
      }
      oauthTimerRef.current = setInterval(() => {
        if (!popup || popup.closed) {
          if (oauthTimerRef.current) {
            clearInterval(oauthTimerRef.current);
            oauthTimerRef.current = null;
          }
          setIsConnecting(false);
          refetchStatus();
          refetchRepos();
        }
      }, 1000);
    } catch (_err) {
      setIsConnecting(false);
      toast.error('Failed to initiate GitHub OAuth authorization.');
    }
  };

  const handleImport = async () => {
    if (!selectedRepo) return;

    setIsImporting(true);
    const toastId = toast.loading(`Cloning and importing ${selectedRepo} on branch ${selectedBranch}...`);

    try {
      const res = await PageService.importGithubRepo({
        spaceId: spaceId || 'personal',
        repoFullName: selectedRepo,
        branch: selectedBranch,
      });

      await queryClient.invalidateQueries({ queryKey: pageKeys.all });
      toast.success(`Imported ${selectedRepo}`, { id: toastId });
      setIsOpen(false);
      setSelectedRepo(null);

      const targetPageId = res?.pageId || res?.rootDocId;
      if (targetPageId) {
        const resolvedSpaceId = res.spaceId || spaceId;
        const isPersonal =
          res.isPersonal ?? (!resolvedSpaceId || resolvedSpaceId === 'personal');
        router.push(
          buildPageEditorHref(targetPageId, {
            spaceKind: isPersonal ? 'personal' : 'project',
            projectId: isPersonal ? null : resolvedSpaceId,
          }),
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'GitHub import failed', { id: toastId });
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="sm:max-w-[540px] p-6 bg-background border border-border/80 shadow-raised-200 rounded-md gap-4">
        <DialogHeader>
          <DialogTitle className="text-16 font-semibold text-foreground tracking-tight">
            Import GitHub repository
          </DialogTitle>
          <DialogDescription className="sr-only">
            Select and import a GitHub repository into this project.
          </DialogDescription>
        </DialogHeader>

        {/* Body content based on connection status */}
        {isStatusLoading ? (
          <div className="flex flex-col items-center justify-center h-48 gap-2 text-muted-foreground">
            <Loader2 className="size-5 animate-spin motion-reduce:animate-none" />
            <span className="text-12">Checking GitHub connection...</span>
          </div>
        ) : !isConnected ? (
          <div className="border border-border/80 rounded-lg p-6 flex flex-col items-center justify-center text-center gap-3 bg-muted/10 my-2">
            <div className="size-11 rounded-full bg-muted/60 flex items-center justify-center text-foreground">
              <FolderGit2 className="size-5" />
            </div>
            <div className="space-y-1 max-w-sm">
              <h4 className="text-12 font-semibold text-foreground">Connect GitHub</h4>
              <p className="text-11 text-muted-foreground leading-relaxed">
                Connect GitHub to import a repository as a page.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              disabled={isConnecting}
              onClick={handleConnect}
              className="h-8 text-12 font-medium px-4 cursor-pointer gap-2 mt-1 relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring"
            >
              {isConnecting ? <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" /> : <ExternalLink className="size-3.5" />}
              <span>{isConnecting ? 'Waiting for authorization...' : 'Connect GitHub'}</span>
            </Button>
          </div>
        ) : (
          <div className="space-y-4 my-2">
            {/* Account Status bar */}
            <div className="flex items-center justify-between p-2.5 rounded-md bg-muted/30 border border-border/60 text-12">
              <div className="flex items-center gap-2 text-foreground font-medium">
                <CheckCircle2 className="size-3.5 text-success" />
                <span>Connected as <strong className="font-semibold">@{accountName}</strong></span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => refetchRepos()}
                className="h-6 px-2 text-11 text-muted-foreground hover:text-foreground cursor-pointer relative before:absolute before:-inset-2 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring"
              >
                <RefreshCw className="size-3 mr-1" />
                Refresh
              </Button>
            </div>

            {/* Repository search and list */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-12 font-medium text-foreground">
                <span>Select repository</span>
                <span className="text-11 text-muted-foreground">{filteredRepos.length} repositories</span>
              </div>

              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                <Input
                  placeholder="Filter repositories..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-8 pl-8 text-13 bg-muted/20 focus-visible:ring-1 focus-visible:ring-ring"
                />
              </div>

              <div className="h-44 border border-border rounded-md overflow-y-auto divide-y divide-border/60 bg-muted/5">
                {isReposLoading ? (
                  <div className="p-2 space-y-1.5">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="flex items-center gap-2 px-2 py-1.5">
                        <Skeleton className="size-3.5 rounded-sm shrink-0" />
                        <Skeleton className="h-3.5 w-44 rounded-sm" />
                      </div>
                    ))}
                  </div>
                ) : filteredRepos.length === 0 ? (
                  <div className="flex items-center justify-center h-full text-12 text-muted-foreground">
                    No repositories found
                  </div>
                ) : (
                  filteredRepos.map((repo) => {
                    const isSelected = selectedRepo === repo.name;
                    return (
                      <button
                        key={repo.id}
                        type="button"
                        onClick={() => setSelectedRepo(repo.name)}
                        className={cn(
                          'w-full text-left px-3 py-2 text-12 flex items-center justify-between transition-colors cursor-pointer relative before:absolute before:-inset-0.5 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none',
                          isSelected
                            ? 'bg-muted text-foreground font-medium'
                            : 'hover:bg-muted/50 text-foreground'
                        )}
                      >
                        <div className="flex items-center gap-2 truncate">
                          <FolderGit2 className="size-3.5 shrink-0" />
                          <span className="truncate">{repo.name}</span>
                        </div>
                        {isSelected && <CheckCircle2 className="size-3.5 shrink-0" />}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Branch Selector */}
            {selectedRepo && (
              <div className="space-y-1.5 pt-1 border-t border-border/50">
                <label className="text-12 font-medium text-foreground flex items-center gap-1.5">
                  <GitBranch className="size-3.5" />
                  <span>Target Branch</span>
                </label>
                {isBranchesLoading ? (
                  <div className="flex flex-wrap gap-1.5">
                    {[1, 2, 3].map((i) => (
                      <Skeleton key={i} className="h-7 w-16 rounded-sm" />
                    ))}
                  </div>
                ) : branches.length === 0 ? (
                  <p className="text-11 text-muted-foreground">
                    This repository has no branches available to import.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {branches.map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setSelectedBranch(b)}
                        className={cn(
                          'px-2.5 py-1 rounded-sm text-12 font-mono transition-colors cursor-pointer border relative before:absolute before:-inset-1.5 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none',
                          selectedBranch === b
                            ? 'bg-foreground text-background border-foreground font-medium'
                            : 'bg-muted/40 text-muted-foreground border-border hover:bg-muted'
                        )}
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <DialogFooter className="flex justify-end gap-2 pt-3">
          <Button
            type="button"
            variant="ghost"
            disabled={isImporting}
            onClick={() => setIsOpen(false)}
            className="h-8 px-3 text-12 font-medium cursor-pointer text-foreground rounded-md hover:bg-muted relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring"
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={
              !isConnected ||
              !selectedRepo ||
              isBranchesLoading ||
              branches.length === 0 ||
              isImporting
            }
            onClick={handleImport}
            className="h-8 px-3 text-12 font-medium cursor-pointer rounded-md shadow-none relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring"
          >
            {isImporting ? 'Importing...' : 'Import Repository'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default ImportGithubModal;
