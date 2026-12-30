import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { experimentKeys } from '../../../sdk/keys';
import { sdkNotify, sdkNotifyError } from '../../../sdk/ports';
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
      sdkNotify.success('SDK token issued', { id: 'exp-token-mutation' });
    },
    onError: (err) => {
      sdkNotifyError('Failed to issue SDK token', err, 'exp-token-mutation-err');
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
      sdkNotify.success('SDK token revoked', { id: 'exp-token-mutation' });
    },
    onError: (err) => {
      sdkNotifyError('Failed to revoke SDK token', err, 'exp-token-mutation-err');
    },
  });
}

export function useTestTokenConnectionMutation() {
  return useMutation({
    mutationFn: (token: string) => tokenClient.testConnection(token),
  });
}
