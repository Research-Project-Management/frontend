'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost, apiPatch, apiDelete } from '@/shared/lib/api';
import { toast } from 'sonner';
import type {
  Label,
  CreateLabelInput,
  UpdateLabelInput,
} from '../types/label.types';
import { getErrorMessage } from '@/shared/lib/utils';

export const userLabelKeys = {
  all: ['labels'] as const,
  list: () => ['labels', 'user'] as const,
};

// ── 1. Fetch Labels (Flat User model) ──────────────────────────────

export function useUserLabels() {
  return useQuery({
    queryKey: userLabelKeys.list(),
    queryFn: async () => {
      const res = await apiGet<{ labels?: Label[] }>('/api/v1/spaces/personal/labels');
      return res.labels ?? [];
    },
    staleTime: 1000 * 60 * 3,
  });
}

// ── 2. Create Label ────────────────────────────────────────────────────────────

export function useCreateUserLabel() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateLabelInput) => {
      const res = await apiPost<{ label?: Label }>('/api/v1/spaces/personal/labels', input);
      return res.label!;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: userLabelKeys.all });
      toast.success('Label created');
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err) || 'Failed to create label');
    },
  });
}

// ── 3. Update Label ────────────────────────────────────────────────────────────

export function useUpdateUserLabel() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      labelId,
      ...input
    }: UpdateLabelInput & { labelId: string }) => {
      const res = await apiPatch<{ label?: Label }>(
        `/api/v1/spaces/personal/labels/${labelId}`,
        input,
      );
      return res.label!;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: userLabelKeys.all });
      toast.success('Label updated');
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err) || 'Failed to update label');
    },
  });
}

// ── 4. Delete Label ────────────────────────────────────────────────────────────

export function useDeleteUserLabel() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (labelId: string) => {
      await apiDelete<{ message?: string }>(`/api/v1/spaces/personal/labels/${labelId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: userLabelKeys.all });
      toast.success('Label deleted');
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err) || 'Failed to delete label');
    },
  });
}
