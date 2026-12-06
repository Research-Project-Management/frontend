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
      experimentsNotify.success(label, { id: 'exp-token-copy' });
    }
  };

  return {
    visibleTokens,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    apiBaseUrl: resolveApiBaseUrl(),
    issueToken: issueMutation.mutateAsync,
    isIssuing: issueMutation.isPending,
    revokeToken: revokeMutation.mutateAsync,
    isRevoking: revokeMutation.isPending,
    copyWithToast,
  };
}
