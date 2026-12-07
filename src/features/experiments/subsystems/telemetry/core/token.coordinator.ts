'use client';

import { useMemo } from 'react';
import {
  copyTextWithFeedback,
  resolveApiBaseUrl,
} from '../../../core/adapters/env.adapter';
import { experimentsNotify } from '../../../core/adapters/notify.adapter';
import { ensureExperimentsPortsRegistered } from '../../../core/coordinator/ports.bootstrap';
import { useExperimentsUIStore } from '../../../core/store/ui.store';
import { filterTokens } from '../domain/token.domain';
import {
  useIssueTokenMutation,
  useRevokeTokenMutation,
  useTokensQuery,
} from '../sdk/token.queries';

ensureExperimentsPortsRegistered();

export function useTokensCoordinator(spaceId: string | null) {
  const query = useTokensQuery(spaceId);
  const searchQuery = useExperimentsUIStore((s) => s.searchQuery);
  const issueMutation = useIssueTokenMutation(spaceId);
  const revokeMutation = useRevokeTokenMutation(spaceId);

  const visibleTokens = useMemo(
    () => filterTokens(query.data ?? [], searchQuery),
    [query.data, searchQuery],
  );

  const copyWithToast = async (text: string, label = 'Copied to clipboard') => {
    const ok = await copyTextWithFeedback(text);
    if (ok) {
      experimentsNotify.success(label, { id: 'exp-clipboard' });
    } else {
      experimentsNotify.error('Failed to copy to clipboard', { id: 'exp-clipboard' });
    }
  };

  const apiBaseUrl = resolveApiBaseUrl();

  const downloadSdkBundle = (
    filename: 'flux_exp.py' | 'flux_exp.ts' | 'flux-exp-pkg.zip',
  ) => {
    if (typeof window === 'undefined') return;
    const base = apiBaseUrl.replace(/\/$/, '');
    const url = `${base}/api/v1/experiments/ingest/sdk/${filename}`;
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = 'noopener';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    experimentsNotify.success(`Downloaded ${filename}`, { id: 'exp-sdk-download' });
  };

  return {
    visibleTokens,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    apiBaseUrl,
    issueToken: issueMutation.mutateAsync,
    isIssuing: issueMutation.isPending,
    revokeToken: revokeMutation.mutateAsync,
    isRevoking: revokeMutation.isPending,
    copyWithToast,
    downloadSdkBundle,
  };
}
