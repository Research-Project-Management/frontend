'use client';

/**
 * GithubTab.tsx
 *
 * GitHub repository sync tab inside SettingsModal.
 */

import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Loader2 } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useIntegrations } from '@/features/settings/hooks/use-integrations';
import { useGithubSync } from '../hooks/useGithubSync';
import { GitHubIcon } from '@/shared/components/icons/IntegrationIcons';
import { Button } from '@/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { Input } from '@/shared/components/ui/input';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/components/ui/alert-dialog';
import { SearchableSelectPopover } from '@/features/editor/core/surface/SearchableSelectPopover';
import {
  pushChangesSchema,
  linkRepoSchema,
  createRepoSchema,
  type PushChangesFormValues,
  type LinkRepoFormValues,
  type CreateRepoFormValues,
} from '@/features/editor/domain/types/core.types';

interface GithubTabProps {
  pageId?: string;
  pageTitle?: string;
}

export function GithubTab({ pageId, pageTitle }: GithubTabProps) {
  const { integrations, connect, isConnecting } = useIntegrations();

  const githubIntegration = integrations.find((i) => i.provider === 'github');
  const isGithubConnected =
    githubIntegration?.status === 'connected' && !githubIntegration.needsReconnect;

  const [isCreatingNew, setIsCreatingNew] = useState<boolean>(false);
  const [showChangeRepo, setShowChangeRepo] = useState<boolean>(false);
  const [isPullConfirmOpen, setIsPullConfirmOpen] = useState<boolean>(false);

  const {
    linkData,
    repos: userRepos,
    isLoadingRepos,
    linkMutation,
    createAndLinkMutation,
    pushMutation,
    pullMutation,
  } = useGithubSync({
    pageId,
    pageTitle,
    enabled: isGithubConnected,
    fetchRepos: isGithubConnected,
    onLinkSuccess: () => setShowChangeRepo(false),
    onCreateSuccess: () => setIsCreatingNew(false),
  });

  const linkedRepo = linkData?.link;
  const isLinked = Boolean(linkedRepo && !showChangeRepo);

  const {
    register: registerPush,
    handleSubmit: handleSubmitPush,
    setValue: setPushValue,
    formState: { errors: pushErrors },
  } = useForm<PushChangesFormValues>({
    resolver: zodResolver(pushChangesSchema),
    defaultValues: {
      commitMessage: 'Update document from Flux',
      targetBranch: linkedRepo?.branch || 'main',
    },
  });

  useEffect(() => {
    if (linkedRepo?.branch) {
      setPushValue('targetBranch', linkedRepo.branch);
    }
  }, [linkedRepo?.branch, setPushValue]);

  const {
    register: registerLink,
    control: linkControl,
    handleSubmit: handleSubmitLink,
    setValue: setLinkValue,
    formState: { errors: linkErrors },
  } = useForm<LinkRepoFormValues>({
    resolver: zodResolver(linkRepoSchema),
    defaultValues: {
      selectedRepo: '',
      targetBranch: 'main',
    },
  });

  const {
    register: registerCreate,
    control: createControl,
    handleSubmit: handleSubmitCreate,
    setValue: setCreateValue,
    formState: { errors: createErrors },
  } = useForm<CreateRepoFormValues>({
    resolver: zodResolver(createRepoSchema),
    defaultValues: {
      newRepoName: (pageTitle || 'my-document')
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '-')
        .replace(/-+/g, '-'),
      newRepoPrivate: true,
    },
  });

  const selectedRepo = useWatch({ control: linkControl, name: 'selectedRepo' }) ?? '';
  const newRepoPrivate = useWatch({ control: createControl, name: 'newRepoPrivate' }) ?? true;

  const onPushSubmit = (data: PushChangesFormValues) => {
    pushMutation.mutate({
      commitMessage: data.commitMessage,
      branch: data.targetBranch || linkedRepo?.branch || 'main',
    });
  };

  const onLinkSubmit = (data: LinkRepoFormValues) => {
    linkMutation.mutate(
      {
        repoFullName: data.selectedRepo,
        branch: data.targetBranch.trim() || 'main',
      },
      {
        onSuccess: () => {
          setShowChangeRepo(false);
          setIsCreatingNew(false);
        },
      },
    );
  };

  const onCreateSubmit = (data: CreateRepoFormValues) => {
    createAndLinkMutation.mutate(
      {
        name: data.newRepoName.trim(),
        isPrivate: data.newRepoPrivate,
        defaultBranch: 'main',
      },
      {
        onSuccess: () => {
          setShowChangeRepo(false);
          setIsCreatingNew(false);
        },
      },
    );
  };

  if (!isGithubConnected) {
    return (
      <div className="p-4 rounded-lg border border-border bg-card/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="size-9 rounded-md bg-muted flex items-center justify-center shrink-0">
            <GitHubIcon className="size-5 text-foreground" />
          </div>
          <div>
            <h4 className="text-13 font-medium text-foreground">GitHub</h4>
            <p className="text-xs text-muted-foreground mt-0.5">
              Connect a repository to push and pull changes.
            </p>
          </div>
        </div>
        <Button
          size="sm"
          onClick={() => connect('github')}
          disabled={isConnecting}
          className="h-8 text-xs gap-1.5 shrink-0 cursor-pointer"
        >
          {isConnecting && <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />}
          Connect
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
        <div className="flex items-center gap-2 text-xs text-foreground min-w-0">
          <GitHubIcon className="size-4 text-foreground shrink-0" />
          <span className="font-medium truncate">
            {githubIntegration?.accountName || 'GitHub'}
          </span>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => connect('github')}
          disabled={isConnecting}
          className="h-7 text-xs px-2.5 shrink-0 cursor-pointer"
        >
          {isConnecting && <Loader2 className="size-3 animate-spin motion-reduce:animate-none mr-1.5" />}
          Reconnect
        </Button>
      </div>

      {isLinked && linkedRepo && !showChangeRepo && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <a
                  href={`https://github.com/${linkedRepo.repoFullName}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-13 font-medium text-foreground hover:underline inline-flex items-center gap-1 truncate"
                >
                  <span className="truncate">{linkedRepo.repoFullName}</span>
                  <ArrowUpRight className="size-3 shrink-0 text-muted-foreground" />
                </a>
                <span className="font-mono text-11 px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                  {linkedRepo.branch || 'main'}
                </span>
              </div>
              <p className="text-11 text-muted-foreground mt-0.5">
                {linkedRepo.lastSyncedAt
                  ? `Last synced ${new Date(linkedRepo.lastSyncedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`
                  : 'Not synced yet'}
              </p>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs h-7 px-2 text-muted-foreground hover:text-foreground shrink-0 cursor-pointer"
                >
                  Change
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44 text-xs">
                <DropdownMenuItem
                  className="text-xs cursor-pointer"
                  onClick={() => {
                    setIsCreatingNew(false);
                    setShowChangeRepo(true);
                  }}
                >
                  Switch repository
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="text-xs cursor-pointer"
                  onClick={() => {
                    setIsCreatingNew(true);
                    setShowChangeRepo(true);
                  }}
                >
                  Create new repository
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <form onSubmit={handleSubmitPush(onPushSubmit)} className="space-y-1">
            <div className="flex items-center gap-2">
              <Input
                {...registerPush('commitMessage')}
                aria-label="Commit message"
                placeholder="Commit message"
                className="h-8 text-xs bg-background flex-1 min-w-0"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsPullConfirmOpen(true)}
                disabled={pullMutation.isPending}
                className="h-8 px-3 text-xs gap-1.5 shrink-0 cursor-pointer"
              >
                {pullMutation.isPending && (
                  <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                )}
                Pull
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={pushMutation.isPending}
                className="h-8 px-3.5 text-xs gap-1.5 shrink-0 cursor-pointer"
              >
                {pushMutation.isPending && (
                  <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                )}
                Push
              </Button>
            </div>
            {pushErrors.commitMessage && (
              <p className="text-11 text-destructive">{pushErrors.commitMessage.message}</p>
            )}
          </form>
        </div>
      )}

      {(!isLinked || showChangeRepo) && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-13 font-medium text-foreground">GitHub sync</h4>
              <p className="text-11 text-muted-foreground">
                Sync this document with a GitHub repository
              </p>
            </div>
            <div
              role="tablist"
              aria-label="Repository mode"
              className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-muted text-11 font-medium text-muted-foreground shrink-0"
            >
              <Button variant="ghost"
                type="button"
                role="tab"
                aria-selected={!isCreatingNew}
                onClick={() => setIsCreatingNew(false)}
                className={`h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2 px-2 py-1 rounded transition-colors cursor-pointer ${
                  !isCreatingNew
                    ? 'bg-background text-foreground shadow-2xs'
                    : 'hover:text-foreground'
                }`}
              >
                Existing
              </Button>
              <Button variant="ghost"
                type="button"
                role="tab"
                aria-selected={isCreatingNew}
                onClick={() => setIsCreatingNew(true)}
                className={`h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2 px-2 py-1 rounded transition-colors cursor-pointer ${
                  isCreatingNew
                    ? 'bg-background text-foreground shadow-2xs'
                    : 'hover:text-foreground'
                }`}
              >
                Create new
              </Button>
            </div>
          </div>

          {!isCreatingNew ? (
            <form onSubmit={handleSubmitLink(onLinkSubmit)} className="space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px_auto] items-end gap-2">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="github-repo-select"
                    className="text-xs font-medium text-foreground"
                  >
                    Repository
                  </label>
                  <SearchableSelectPopover
                    id="github-repo-select"
                    value={selectedRepo}
                    options={userRepos.map((repo) => ({
                      value: repo.id,
                      label: repo.name,
                    }))}
                    isLoading={isLoadingRepos}
                    onValueChange={(val) =>
                      setLinkValue('selectedRepo', val, { shouldValidate: true })
                    }
                    placeholder={isLoadingRepos ? 'Loading...' : 'Select repository'}
                    emptyText="No matching repositories"
                    loadingText="Loading repositories..."
                    searchPlaceholder="Search repositories..."
                    searchAriaLabel="Search GitHub repositories"
                    triggerAriaLabel="Select GitHub repository"
                    listboxAriaLabel="GitHub repositories"
                    triggerClassName="w-full h-8 text-xs bg-background rounded-md border-border"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-foreground">Branch</label>
                  <Input
                    {...registerLink('targetBranch')}
                    aria-label="Target Branch"
                    placeholder="main"
                    className="h-8 text-xs bg-background"
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  {showChangeRepo && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setShowChangeRepo(false)}
                      className="h-8 text-xs cursor-pointer"
                    >
                      Cancel
                    </Button>
                  )}
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!selectedRepo || linkMutation.isPending}
                    className="h-8 px-3.5 text-xs gap-1.5 cursor-pointer"
                  >
                    {linkMutation.isPending && (
                      <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                    )}
                    Link
                  </Button>
                </div>
              </div>

              {(linkErrors.selectedRepo || linkErrors.targetBranch) && (
                <p className="text-11 text-destructive">
                  {linkErrors.selectedRepo?.message || linkErrors.targetBranch?.message}
                </p>
              )}
            </form>
          ) : (
            <form onSubmit={handleSubmitCreate(onCreateSubmit)} className="space-y-3">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-foreground">Repository name</label>
                <Input
                  {...registerCreate('newRepoName')}
                  aria-label="New Repository Name"
                  placeholder="my-document"
                  className="h-8 text-xs bg-background"
                />
                {createErrors.newRepoName && (
                  <p className="text-11 text-destructive">
                    {createErrors.newRepoName.message}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="private-repo-check"
                    checked={newRepoPrivate}
                    onCheckedChange={(checked) => setCreateValue('newRepoPrivate', Boolean(checked))}
                  />
                  <label
                    htmlFor="private-repo-check"
                    className="text-xs text-foreground cursor-pointer select-none"
                  >
                    Private repository
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  {showChangeRepo && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setShowChangeRepo(false)}
                      className="h-8 text-xs cursor-pointer"
                    >
                      Cancel
                    </Button>
                  )}
                  <Button
                    type="submit"
                    size="sm"
                    disabled={createAndLinkMutation.isPending}
                    className="h-8 px-4 text-xs gap-1.5 cursor-pointer"
                  >
                    {createAndLinkMutation.isPending && (
                      <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                    )}
                    Create & link
                  </Button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}

      {isPullConfirmOpen && (
        <AlertDialog open={isPullConfirmOpen} onOpenChange={setIsPullConfirmOpen}>
          <AlertDialogContent className="w-[95vw] sm:max-w-md font-sans">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-sm font-semibold">
                Pull from GitHub
              </AlertDialogTitle>
              <AlertDialogDescription className="text-xs leading-relaxed">
                This will overwrite files in this document with the latest commits from{' '}
                <code className="text-foreground font-mono">
                  {linkedRepo?.repoFullName}
                </code>{' '}
                (<code className="text-foreground font-mono">{linkedRepo?.branch || 'main'}</code>).
                Any unpushed changes will be replaced.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="h-8 text-xs cursor-pointer">
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                className="h-8 text-xs cursor-pointer"
                onClick={() => {
                  setIsPullConfirmOpen(false);
                  pullMutation.mutate({ branch: linkedRepo?.branch || 'main' });
                }}
              >
                Pull
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
