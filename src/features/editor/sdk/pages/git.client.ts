/**
 * git.client.ts
 *
 * GoF Facade + Virtual Single-Flight Proxy (`coalesce`) for Backend `TokenController`.
 */

import { contractDeletePath, contractGetPath, contractPostPath } from '@/shared/lib/contract-api';
import { resolveSdkSpaceId } from './scope-port';

export interface GitToken {
  id: string;
  label: string;
  prefix: string;
  createdAt: string;
  expiresAt: string;
  lastUsedAt: string | null;
}

export interface CreatedGitToken extends GitToken {
  token: string;
}

export interface GitRepoInfo {
  enabled: boolean;
  repoId: string;
  cloneUrl: string;
  branch: string;
  username: string;
  canPush: boolean;
  maxTokens: number;
  tokens: GitToken[];
}

export interface ImportGithubRepoInput {
  spaceId?: string;
  pageId?: string;
  title?: string;
  repoFullName: string;
  branch?: string;
}

export interface ImportGithubRepoResult {
  pageId: string;
  rootDocId: string;
  spaceId: string;
  isPersonal: boolean;
  importedCount: number;
  commitSha: string;
  repoFullName: string;
  branch: string;
}

const inFlight = new Map<string, Promise<unknown>>();

function assertTypedPromise<T>(_p: Promise<unknown>): asserts _p is Promise<T> {}

function coalesce<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const active = inFlight.get(key);
  if (active) {
    assertTypedPromise<T>(active);
    return active;
  }

  const req = fn().finally(() => {
    inFlight.delete(key);
  });
  inFlight.set(key, req);
  return req;
}

export const gitApi = {
  getRepoInfo: (
    spaceId: string,
    opts?: { pageId?: string },
  ): Promise<GitRepoInfo> => {
    const sid = resolveSdkSpaceId(spaceId);
    const pid = opts?.pageId?.trim();
    return coalesce(`repo:${sid}:${pid ?? ''}`, () =>
      contractGetPath('/api/v1/spaces/{spaceId}/pages/git', { spaceId: sid } as never, { params: pid && pid !== sid ? { pageId: pid } : undefined }) as Promise<GitRepoInfo>,
    );
  },

  createToken: (label?: string): Promise<CreatedGitToken> => {
    const clean = label?.trim();
    return contractPostPath('/api/v1/git/tokens', {}, { ...(clean ? { label: clean.slice(0, 100) } : {}) } as never) as Promise<CreatedGitToken>;
  },

  revokeToken: (tokenId: string): Promise<{ success: boolean }> =>
    contractDeletePath('/api/v1/git/tokens/{tokenId}', { tokenId } as never) as Promise<{ success: boolean }>,

  importGithubRepo: (dto: ImportGithubRepoInput): Promise<ImportGithubRepoResult> =>
    contractPostPath('/api/v1/integrations/github/pages/import', {}, {
      ...dto,
      ...(dto.spaceId ? { spaceId: resolveSdkSpaceId(dto.spaceId) } : {}),
    } as never) as Promise<ImportGithubRepoResult>,
};
