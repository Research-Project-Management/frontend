import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { experimentKeys } from '../../../sdk/keys';
import { sdkNotify } from '../../../sdk/ports';
import { tokenClient } from './token.client';

export function useTokensQuery(spaceId: string | null) {
  return useQuery({
    queryKey: experimentKeys.tokens(spaceId ?? ''),
    queryFn: () => tokenClient.list(spaceId ?? ''),
    enabled: Boolean(spaceId),
  });
}

export function useIssueTokenMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return tokenClient.issue(spaceId, name);
    },
    onSuccess: () => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.tokens(spaceId) });
      }
      sdkNotify.success('SDK token issued', { id: 'exp-token-issue' });
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to issue SDK token', {
        id: 'exp-token-issue-err',
      });
    },
  });
}

export function useRevokeTokenMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return tokenClient.revoke(spaceId, id);
    },
    onSuccess: () => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.tokens(spaceId) });
      }
      sdkNotify.success('SDK token revoked', { id: 'exp-token-revoke' });
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to revoke SDK token', {
        id: 'exp-token-revoke-err',
      });
    },
  });
}
