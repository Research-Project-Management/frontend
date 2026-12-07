import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { experimentKeys } from '../../../sdk/keys';
import { sdkNotify } from '../../../sdk/ports';
import type { CreateSweepPayload, UpdateSweepPayload } from '../types/sweep.types';
import { sweepClient } from './sweep.client';

export function useSweepsQuery(spaceId: string | null) {
  return useQuery({
    queryKey: experimentKeys.sweeps(spaceId ?? ''),
    queryFn: () => sweepClient.list(spaceId ?? ''),
    enabled: Boolean(spaceId),
  });
}

export function useSweepAnalysisQuery(spaceId: string | null, sweepId: string | null) {
  return useQuery({
    queryKey: experimentKeys.sweepAnalysis(spaceId ?? '', sweepId ?? ''),
    queryFn: () => sweepClient.analyze(spaceId ?? '', sweepId ?? ''),
    enabled: Boolean(spaceId && sweepId),
  });
}

export function useCreateSweepMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateSweepPayload) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return sweepClient.create(spaceId, body);
    },
    onSuccess: () => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.sweeps(spaceId) });
      }
      sdkNotify.success('Hyperparameter sweep created', { id: 'exp-sweep-create' });
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to create sweep', {
        id: 'exp-sweep-create-err',
      });
    },
  });
}

export function useDeleteSweepMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sweepId: string) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return sweepClient.remove(spaceId, sweepId);
    },
    onSuccess: () => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.all(spaceId) });
      }
      sdkNotify.success('Sweep deleted', { id: 'exp-sweep-del' });
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to delete sweep', {
        id: 'exp-sweep-del-err',
      });
    },
  });
}

export function useAskSweepTrialMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sweepId: string) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return sweepClient.askTrial(spaceId, sweepId);
    },
    onSuccess: (res) => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.all(spaceId) });
      }
      sdkNotify.success(`Suggested Trial #${res.trialNumber}: ${res.runName}`, {
        id: 'exp-sweep-ask',
      });
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to suggest next trial', {
        id: 'exp-sweep-ask-err',
      });
    },
  });
}

export function useUpdateSweepMutation(spaceId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ sweepId, body }: { sweepId: string; body: UpdateSweepPayload }) => {
      if (!spaceId) throw new Error('Workspace space is not ready');
      return sweepClient.update(spaceId, sweepId, body);
    },
    onSuccess: () => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.all(spaceId) });
      }
    },
    onError: (err) => {
      sdkNotify.error(err instanceof Error ? err.message : 'Failed to update sweep', {
        id: 'exp-sweep-update-err',
      });
    },
  });
}
