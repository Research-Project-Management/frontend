'use client';

import { GitBranch, Loader2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Label } from '@/shared/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select';
import { GitHubIcon } from '@/shared/components/icons/IntegrationIcons';
import {
  useGithubRepositoriesCoordinator,
  useGithubSourceCoordinator,
} from '../../core/coordinator/github-source.coordinator';

interface LogRunSourceFieldsProps {
  repository: string;
  branch: string;
  onRepositoryChange: (value: string) => void;
  onBranchChange: (value: string) => void;
}

export function LogRunSourceFields({
  repository,
  branch,
  onRepositoryChange,
  onBranchChange,
}: LogRunSourceFieldsProps) {
  const { connected, connect, isConnecting, isLoading: isConnectionLoading } = useGithubSourceCoordinator();
  const { repositoriesQuery: reposQuery, branchesQuery } = useGithubRepositoriesCoordinator(
    Boolean(connected),
    repository,
  );
  const branchOptions = Array.from(
    new Set([
      ...(branch.trim() ? [branch.trim()] : []),
      ...(branchesQuery.data ?? []),
    ]),
  );

  if (isConnectionLoading) {
    return (
      <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2.5 text-12 text-muted-foreground">
        <Loader2 className="size-3.5 animate-spin" />
        Checking GitHub connection…
      </div>
    );
  }

  if (!connected) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/40 px-3 py-2.5">
        <div className="min-w-0">
          <p className="text-12 font-medium text-foreground">Source repository</p>
          <p className="text-11 text-muted-foreground">Connect GitHub to read repository and branch data.</p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={() => void connect()} disabled={isConnecting}>
          {isConnecting ? <Loader2 className="size-3.5 animate-spin" /> : <GitHubIcon className="size-3.5" />}
          Connect GitHub
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <GitHubIcon className="size-3.5" />
        <span className="text-12 font-medium text-foreground">Source repository</span>
        <span className="text-11 text-success">Connected</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5 min-w-0">
          <Label htmlFor="log-run-source-repository" className="text-12 font-medium text-foreground">Repository</Label>
          <Select value={repository || undefined} onValueChange={(value) => { onRepositoryChange(value); onBranchChange(''); }}>
            <SelectTrigger id="log-run-source-repository" className="h-8 w-full text-12 font-mono">
              <SelectValue
                className="min-w-0 flex-1 text-left"
                placeholder={reposQuery.isLoading ? 'Loading…' : 'Select repository'}
              />
            </SelectTrigger>
            <SelectContent className="w-[var(--radix-select-trigger-width)]">
              {(reposQuery.data ?? []).map((repo) => (
                <SelectItem key={repo.id} value={repo.id} className="font-mono text-12">{repo.name}</SelectItem>
              ))}
              {!reposQuery.isLoading && !reposQuery.isError && (reposQuery.data ?? []).length === 0 && (
                <div className="px-2 py-1.5 text-12 text-muted-foreground">No repositories found.</div>
              )}
            </SelectContent>
          </Select>
          {reposQuery.isError && <p className="text-11 text-destructive">Could not load repositories.</p>}
        </div>
        <div className="space-y-1.5 min-w-0">
          <Label htmlFor="log-run-source-branch" className="text-12 font-medium text-foreground">Branch</Label>
          <Select value={branch || undefined} onValueChange={onBranchChange} disabled={!repository || branchesQuery.isError}>
            <SelectTrigger id="log-run-source-branch" className="h-8 w-full text-12 font-mono">
              <GitBranch className="size-3.5 text-muted-foreground" />
              <SelectValue
                className="min-w-0 flex-1 text-left"
                placeholder={branchesQuery.isLoading ? 'Loading…' : 'Select branch'}
              />
            </SelectTrigger>
            <SelectContent className="w-[var(--radix-select-trigger-width)]">
              {branchOptions.map((name) => (
                <SelectItem key={name} value={name} className="font-mono text-12">{name}</SelectItem>
              ))}
              {!branchesQuery.isLoading && !branchesQuery.isError && repository && branchOptions.length === 0 && (
                <div className="px-2 py-1.5 text-12 text-muted-foreground">No branches found.</div>
              )}
            </SelectContent>
          </Select>
          {branchesQuery.isError && <p className="text-11 text-destructive">Could not load branches.</p>}
        </div>
      </div>
    </div>
  );
}
