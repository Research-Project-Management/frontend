'use client';

import { useMemo } from 'react';
import {
  copyTextWithFeedback,
  resolveApiBaseUrl,
} from '../../../core/adapters/env.adapter';
import { ensureExperimentsPortsRegistered } from '../../../core/coordinator/ports.bootstrap';
import { sdkNotify } from '../../../sdk/ports';
import { useExperimentsUIStore } from '../../../core/store/ui.store';
import { filterTokens } from '../domain/token.domain';
import type { SdkBundleFilename } from '../domain/token.domain';
import {
  useIssueTokenMutation,
  useRevokeTokenMutation,
  useTestTokenConnectionMutation,
  useTokensQuery,
} from '../sdk/token.queries';

ensureExperimentsPortsRegistered();

export function useTokensCoordinator(spaceId: string | null) {
  const query = useTokensQuery(spaceId);
  const searchQuery = useExperimentsUIStore((s) => s.viewSearchQuery);
  const issueMutation = useIssueTokenMutation(spaceId);
  const revokeMutation = useRevokeTokenMutation(spaceId);
  const testConnectionMutation = useTestTokenConnectionMutation();

  const visibleTokens = useMemo(
    () => filterTokens(query.data ?? [], searchQuery),
    [query.data, searchQuery],
  );

  const copyWithToast = async (
    text: string,
    label = 'Copied to clipboard',
  ): Promise<boolean> => {
    const ok = await copyTextWithFeedback(text);
    if (ok) {
      sdkNotify.success(label, { id: 'exp-clipboard' });
    } else {
      sdkNotify.error('Failed to copy to clipboard', { id: 'exp-clipboard' });
    }
    return ok;
  };

  const apiBaseUrl = resolveApiBaseUrl();

  const downloadSdkBundle = (
    filename: SdkBundleFilename,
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
    testConnection: testConnectionMutation.mutateAsync,
    copyWithToast,
    downloadSdkBundle,
  };
}
