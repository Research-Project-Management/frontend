import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { experimentKeys } from '../../../sdk/keys';
import { sdkNotify, sdkNotifyError } from '../../../sdk/ports';
import type {
  CreateSweepPayload,
  SweepMethod,
  UpdateSweepPayload,
} from '../types/sweep.types';
import { sweepClient } from './sweep.client';

export function useSweepsQuery(
  spaceId: string | null,
  method?: SweepMethod,
  enabled = true,
) {
  return useQuery({
    queryKey: experimentKeys.sweeps(spaceId ?? '', method),
    queryFn: () => sweepClient.list(spaceId ?? '', undefined, method),
    enabled: Boolean(spaceId && enabled),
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
    onSuccess: (res) => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.sweeps(spaceId) });
      }
      sdkNotify.success(`Sweep "${res.name}" created`, { id: 'exp-sweep-mutation' });
    },
    onError: (err) => {
      sdkNotifyError('Failed to create sweep', err, 'exp-sweep-create-err');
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
        void qc.invalidateQueries({ queryKey: experimentKeys.sweeps(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.runsPrefix(spaceId) });
      }
      sdkNotify.success('Sweep deleted', { id: 'exp-sweep-mutation' });
    },
    onError: (err) => {
      sdkNotifyError('Failed to delete sweep', err, 'exp-sweep-mutation-err');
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
    onSuccess: (res, sweepId) => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.sweeps(spaceId) });
        void qc.invalidateQueries({
          queryKey: experimentKeys.sweepAnalysis(spaceId, sweepId),
        });
        void qc.invalidateQueries({ queryKey: experimentKeys.runsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.runFacetsPrefix(spaceId) });
        void qc.invalidateQueries({ queryKey: experimentKeys.groupsPrefix(spaceId) });
      }
      sdkNotify.success(`Trial #${res.trialNumber} suggested`, {
        id: 'exp-sweep-trial',
        description: res.runName,
      });
    },
    onError: (err) => {
      sdkNotifyError('Failed to suggest next trial', err, 'exp-sweep-trial-err');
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
    onSuccess: (_res, variables) => {
      if (spaceId) {
        void qc.invalidateQueries({ queryKey: experimentKeys.sweeps(spaceId) });
        void qc.invalidateQueries({
          queryKey: experimentKeys.sweepAnalysis(spaceId, variables.sweepId),
        });
      }
    },
    onError: (err) => {
      sdkNotifyError('Failed to update sweep', err, 'exp-sweep-update-err');
    },
  });
}
