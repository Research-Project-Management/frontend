'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { LabelService } from '../services/label.service';
import type {
  CreateLabelInput,
  UpdateLabelInput,
  CreateProjectLabelInput,
  UpdateProjectLabelInput,
  ReorderLabelItem,
  LabelType,
  Label,
} from '../types/label.types';

// ── Query Keys ────────────────────────────────────────────────────────────────

export const labelKeys = {
  all: ['labels'] as const,
  list: (type?: LabelType) =>
    ['labels', type ?? 'all'] as const,
  project: (projectId: string, type?: string) =>
    ['project-labels', projectId, type ?? 'all'] as const,
};

// ── Project-Scoped Hooks ─────────────────────────────────────────────────────

export function useProjectLabels(projectId: string, type?: string) {
  return useQuery<Label[]>({
    queryKey: labelKeys.project(projectId, type),
    queryFn: () => LabelService.getProjectLabels(projectId, type),
    enabled: Boolean(projectId),
  });
}

export function useCreateProjectLabel(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateProjectLabelInput) =>
      LabelService.createProjectLabel(projectId, input),
    onSuccess: (newLabel) => {
      queryClient.invalidateQueries({ queryKey: ['project-labels', projectId] });
      queryClient.invalidateQueries({ queryKey: ['labels'] });
      queryClient.invalidateQueries({ queryKey: ['project-work-items', projectId] });
      queryClient.invalidateQueries({ queryKey: ['work-items', projectId] });
      toast.success(`Label "${newLabel.name}" created`, { id: 'settings-label' });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to create label', { id: 'settings-label' });
    },
  });
}

export function useUpdateProjectLabel(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      labelId,
      ...input
    }: UpdateProjectLabelInput & { labelId: string }) =>
      LabelService.updateProjectLabel(projectId, labelId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project-labels', projectId] });
      queryClient.invalidateQueries({ queryKey: ['labels'] });
      queryClient.invalidateQueries({ queryKey: ['project-work-items', projectId] });
      queryClient.invalidateQueries({ queryKey: ['work-items', projectId] });
      // Label update is immediately reflected in the list
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to update label', { id: 'settings-label' });
    },
  });
}

export function useDeleteProjectLabel(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (labelId: string) =>
      LabelService.deleteProjectLabel(projectId, labelId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project-labels', projectId] });
      queryClient.invalidateQueries({ queryKey: ['labels'] });
      queryClient.invalidateQueries({ queryKey: ['project-work-items', projectId] });
      queryClient.invalidateQueries({ queryKey: ['work-items', projectId] });
      toast.success('Label deleted', { id: 'settings-label' });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to delete label', { id: 'settings-label' });
    },
  });
}

export function useReorderProjectLabels(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (labels: ReorderLabelItem[]) =>
      LabelService.reorderProjectLabels(projectId, labels),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project-labels', projectId] });
      queryClient.invalidateQueries({ queryKey: ['labels'] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to reorder labels', { id: 'settings-label' });
    },
  });
}

// ── Global / Project-Independent Hooks ───────────────────────────────────────

export function useLabels(
  type?: LabelType,
  projectId?: string,
  options?: { enabled?: boolean },
) {
  return useQuery<Label[]>({
    queryKey: projectId ? labelKeys.project(projectId) : labelKeys.list(type),
    queryFn: () => LabelService.list(type, projectId),
    enabled: options?.enabled ?? true,
  });
}

export function useCreateLabel() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateLabelInput & { projectId?: string }) =>
      LabelService.create(input),
    onSuccess: (newLabel) => {
      queryClient.invalidateQueries({ queryKey: labelKeys.all });
      toast.success(`Label "${newLabel.name}" created`, { id: 'settings-label' });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to create label', { id: 'settings-label' });
    },
  });
}

export function useUpdateLabel() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ labelId, ...input }: UpdateLabelInput & { labelId: string }) =>
      LabelService.update(labelId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: labelKeys.all });
      // Label update is immediately reflected in the list
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to update label', { id: 'settings-label' });
    },
  });
}

export function useDeleteLabel() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (labelId: string) => LabelService.delete(labelId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: labelKeys.all });
      toast.success('Label deleted', { id: 'settings-label' });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to delete label', { id: 'settings-label' });
    },
  });
}
