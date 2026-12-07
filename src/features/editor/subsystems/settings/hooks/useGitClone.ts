/**
 * useGitClone.ts
 *
 * Hook managing Git Smart-HTTP repository metadata, Personal Access Token lifecycle,
 * and clipboard copy state across both Personal Space and Project Space.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  gitApi,
  type GitRepoInfo,
  type GitToken,
} from '@/features/editor/core/sdk';

const DEFAULT_MAX_TOKENS = 10;
const COPY_RESET_MS = 2_000;

function useCopyFlag() {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const copy = useCallback((text: string) => {
    if (!text || typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    void navigator.clipboard.writeText(text);
    setCopied(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setCopied(false);
    }, COPY_RESET_MS);
  }, []);

  return { copied, copy };
}

export interface UseGitCloneParams {
  projectId: string;
  pageId?: string;
  open: boolean;
}

export function useGitClone({ projectId, pageId, open }: UseGitCloneParams) {
  const spaceId = projectId?.trim() || (pageId?.trim() ? 'personal' : '');
  const [info, setInfo] = useState<GitRepoInfo | null>(null);
  const [tokens, setTokens] = useState<GitToken[]>([]);
  const [label, setLabel] = useState('');
  const [newToken, setNewToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(() => Boolean(open && spaceId));
  const [loadError, setLoadError] = useState(false);
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const scopeKey = `${open}:${projectId}:${pageId ?? ''}`;
  const [prevScopeKey, setPrevScopeKey] = useState(scopeKey);
  if (scopeKey !== prevScopeKey) {
    setPrevScopeKey(scopeKey);
    setNewToken(null);
    setLoadError(false);
    setLoading(Boolean(open && spaceId));
  }

  const urlCopy = useCopyFlag();
  const tokenCopy = useCopyFlag();

  useEffect(() => {
    if (!spaceId || !open) return undefined;

    let cancelled = false;

    gitApi
      .getRepoInfo(spaceId, { pageId })
      .then((res) => {
        if (cancelled) return;
        if (!res) {
          setLoadError(true);
          return;
        }
        setLoadError(false);
        setInfo(res);
        setTokens(Array.isArray(res.tokens) ? res.tokens : []);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [spaceId, pageId, open]);

  const cloneUrl = info?.cloneUrl || null;

  const maxTokens = info?.maxTokens ?? DEFAULT_MAX_TOKENS;
  const canPush = Boolean(info?.canPush);
  const atLimit = tokens.length >= maxTokens;

  const createToken = useCallback(async () => {
    if (atLimit) {
      toast.error(`Maximum of ${maxTokens} active tokens reached`, { id: 'git-token-create' });
      return;
    }
    setCreating(true);
    try {
      const name = label.trim() || `Token ${new Date().toLocaleDateString('en-US')}`;
      const created = await gitApi.createToken(name);
      setNewToken(created.token);
      setLabel('');
      setTokens((prev) => [
        {
          id: created.id,
          label: created.label,
          prefix: created.prefix,
          createdAt: created.createdAt,
          expiresAt: created.expiresAt,
          lastUsedAt: created.lastUsedAt ?? null,
        },
        ...prev.filter((t) => t.id !== created.id),
      ]);
    } catch (err: unknown) {
      toast.error(err instanceof Error && err.message ? err.message : 'Failed to create token', { id: 'git-token-create' });
    } finally {
      setCreating(false);
    }
  }, [atLimit, label, maxTokens]);

  const revokeToken = useCallback(async (tokenId: string) => {
    setRevokingId(tokenId);
    try {
      await gitApi.revokeToken(tokenId);
      setTokens((prev) => prev.filter((t) => t.id !== tokenId));
    } catch (err: unknown) {
      toast.error(err instanceof Error && err.message ? err.message : 'Failed to revoke token', { id: 'git-token-revoke' });
    } finally {
      setRevokingId(null);
    }
  }, []);

  const copyUrl = useCallback(() => {
    if (!cloneUrl) return;
    urlCopy.copy(`git clone ${cloneUrl}`);
  }, [cloneUrl, urlCopy]);

  const copyToken = useCallback(() => {
    if (!newToken) return;
    tokenCopy.copy(newToken);
  }, [newToken, tokenCopy]);

  return {
    cloneUrl,
    loadError,
    canPush,
    tokens,
    atLimit,
    label,
    setLabel,
    newToken,
    loading,
    creating,
    revokingId,
    copiedUrl: urlCopy.copied,
    copiedToken: tokenCopy.copied,
    copyUrl,
    copyToken,
    createToken,
    revokeToken,
  };
}
