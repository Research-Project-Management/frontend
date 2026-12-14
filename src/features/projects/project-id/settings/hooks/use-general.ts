'use client';

import { useEffect, useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { getErrorMessage } from '@/shared/lib/utils';
import { formatLocalDateKey } from '@/shared/utils/format';
import { useSpaceStore } from '@/features/shell/store/space.store';
import {
  useProjectDetails,
  useUpdateProject,
  useDeleteProject,
  useArchiveProject,
  useRestoreProject,
  type UpdateProjectVariables,
} from '@/features/projects/shell/hooks/use-project';
import { uploadGenericFile } from '@/shared/lib/file-client';
import {
  projectGeneralSchema,
  projectStatusSchema,
  type ProjectGeneralFormValues,
  type ProjectStatusValue,
} from '../schemas/general.schema';

function resolveProjectStatus(raw: unknown): ProjectStatusValue {
  const parsed = projectStatusSchema.safeParse(raw);
  return parsed.success ? parsed.data : 'active';
}

export function useGeneral(projectId: string) {
  const router = useRouter();
  const activeSpaceId = useSpaceStore((s) => s.activeSpace.spaceId);
  const setPersonalSpace = useSpaceStore((s) => s.setPersonalSpace);
  const { project, isLoading, isError } = useProjectDetails(projectId);
  const updateMutation = useUpdateProject();
  const deleteMutation = useDeleteProject();
  const archiveMutation = useArchiveProject();
  const restoreMutation = useRestoreProject();

  const [isUploading, setIsUploading] = useState(false);

  const form = useForm<ProjectGeneralFormValues>({
    resolver: zodResolver(projectGeneralSchema),
    defaultValues: {
      name: '',
      identifier: '',
      description: '',
      institution: '',
      researchField: '',
      status: 'active',
      priority: 'none',
      startDate: null,
      targetDate: null,
      isPrivate: false,
      avatar: null,
      cover: null,
    },
    mode: 'onTouched',
  });

  const { reset, setValue, control, register, handleSubmit, formState } = form;

  // Sync from server
  useEffect(() => {
    if (project) {
      const settings = (project.settings as Record<string, unknown> | undefined) || {};
      reset({
        name: project.name || '',
        identifier: project.identifier || (settings.identifier as string | undefined) || project.key || '',
        description: project.description || '',
        institution: project.institution || '',
        researchField: (settings.researchField as string | undefined) || '',
        avatar: project.avatar || null,
        cover: project.cover || project.coverImage || (settings.cover as string | null | undefined) || null,
        isPrivate: project.isPrivate ?? (settings.isPrivate as boolean | undefined) ?? false,
        status: resolveProjectStatus(settings.status),
        priority: (project.priority as ProjectGeneralFormValues['priority']) || 'none',
        startDate: project.startDate ? formatLocalDateKey(project.startDate) : null,
        targetDate: project.targetDate ? formatLocalDateKey(project.targetDate) : null,
      });
    }
  }, [project, reset]);

  // Reactive field values via useWatch (Rule sub-usewatch-over-watch)
  const name = useWatch({ control, name: 'name' }) ?? '';
  const identifier = useWatch({ control, name: 'identifier' }) ?? '';
  const description = useWatch({ control, name: 'description' }) ?? '';
  const institution = useWatch({ control, name: 'institution' }) ?? '';
  const researchField = useWatch({ control, name: 'researchField' }) ?? '';
  const status = useWatch({ control, name: 'status' }) ?? 'active';
  const priority = useWatch({ control, name: 'priority' }) ?? 'none';
  const startDate = useWatch({ control, name: 'startDate' }) ?? null;
  const targetDate = useWatch({ control, name: 'targetDate' }) ?? null;
  const isPrivate = useWatch({ control, name: 'isPrivate' }) ?? false;
  const avatar = useWatch({ control, name: 'avatar' }) ?? null;
  const cover = useWatch({ control, name: 'cover' }) ?? null;

  const onValidSave = useCallback(
    (values: ProjectGeneralFormValues) => {
      const safeCover =
        values.cover && !values.cover.startsWith('blob:') ? values.cover : undefined;
      const safeAvatar =
        values.avatar && !values.avatar.startsWith('blob:') ? values.avatar : undefined;
      const existingSettings = (project?.settings as Record<string, unknown> | undefined) || {};
      const newSettings = {
        ...existingSettings,
        identifier: values.identifier.toUpperCase(),
        cover: safeCover ?? existingSettings.cover,
        researchField: values.researchField ? values.researchField.trim() : undefined,
        status: values.status,
      };

      updateMutation.mutate(
        {
          projectId,
          name: values.name,
          identifier: values.identifier.toUpperCase(),
          cover: safeCover,
          coverImage: safeCover,
          description: values.description,
          institution: values.institution?.trim() || '',
          avatar: safeAvatar,
          priority: values.priority,
          startDate: values.startDate || null,
          targetDate: values.targetDate || null,
          settings: newSettings,
        } as UpdateProjectVariables,
        {
          onSuccess: () => {
            toast.success('Project details updated', { id: 'settings-general' });
            reset(values);
          },
          onError: (err: unknown) => toast.error((err as Error)?.message || 'Failed to update project', { id: 'settings-general' }),
        },
      );
    },
    [projectId, project, updateMutation, reset]
  );

  const save = useCallback(() => {
    handleSubmit(onValidSave)();
  }, [handleSubmit, onValidSave]);

  const discard = useCallback(() => {
    if (!project) return;
    const settings = (project.settings as Record<string, unknown> | undefined) || {};
    reset({
      name: project.name || '',
      identifier: project.identifier || (settings.identifier as string | undefined) || project.key || '',
      description: project.description || '',
      institution: project.institution || '',
      researchField: (settings.researchField as string | undefined) || '',
      avatar: project.avatar || null,
      cover: project.cover || project.coverImage || (settings.cover as string | null | undefined) || null,
      isPrivate: project.isPrivate ?? (settings.isPrivate as boolean | undefined) ?? false,
      status: resolveProjectStatus(settings.status),
      priority: (project.priority as ProjectGeneralFormValues['priority']) || 'none',
      startDate: project.startDate ? formatLocalDateKey(project.startDate) : null,
      targetDate: project.targetDate ? formatLocalDateKey(project.targetDate) : null,
    });
  }, [project, reset]);

  const setName = useCallback(
    (val: string) => setValue('name', val, { shouldDirty: true, shouldValidate: true }),
    [setValue]
  );

  const setIdentifier = useCallback(
    (val: string) => setValue('identifier', val, { shouldDirty: true, shouldValidate: true }),
    [setValue]
  );

  const setDescription = useCallback(
    (val: string) => setValue('description', val, { shouldDirty: true, shouldValidate: true }),
    [setValue]
  );

  const setInstitution = useCallback(
    (val: string) => setValue('institution', val, { shouldDirty: true, shouldValidate: true }),
    [setValue]
  );

  const setResearchField = useCallback(
    (val: string) => setValue('researchField', val, { shouldDirty: true, shouldValidate: true }),
    [setValue]
  );

  const setStatus = useCallback(
    (val: ProjectStatusValue) => setValue('status', val, { shouldDirty: true, shouldValidate: true }),
    [setValue]
  );

  const setPriority = useCallback(
    (val: ProjectGeneralFormValues['priority']) => setValue('priority', val, { shouldDirty: true, shouldValidate: true }),
    [setValue]
  );

  const setStartDate = useCallback(
    (val: string | null) => setValue('startDate', val, { shouldDirty: true, shouldValidate: true }),
    [setValue]
  );

  const setTargetDate = useCallback(
    (val: string | null) => setValue('targetDate', val, { shouldDirty: true, shouldValidate: true }),
    [setValue]
  );

  const setIsPrivate = useCallback(
    (val: boolean) => setValue('isPrivate', val, { shouldDirty: true, shouldValidate: true }),
    [setValue]
  );

  const handleSelectAvatar = useCallback(
    (val: string) => setValue('avatar', val, { shouldDirty: true }),
    [setValue]
  );

  const handleSelectCover = useCallback(
    (coverUrl: string) => setValue('cover', coverUrl, { shouldDirty: true }),
    [setValue]
  );

  const handleUploadCustomCover = useCallback(
    async (file: File) => {
      try {
        setIsUploading(true);
        const url = await uploadGenericFile(file, projectId);
        setValue('cover', url, { shouldDirty: true });
        toast.success('Cover uploaded', { id: 'settings-general' });
      } catch (err: unknown) {
        toast.error(getErrorMessage(err) || 'Failed to upload cover', { id: 'settings-general' });
      } finally {
        setIsUploading(false);
      }
    },
    [projectId, setValue]
  );

  const isArchived = Boolean(
    project?.isActive === false || project?.isArchived || Boolean((project?.settings as Record<string, unknown> | undefined)?.isArchived)
  );

  const toggleArchive = useCallback(() => {
    if (isArchived) {
      restoreMutation.mutate({ projectId });
    } else {
      archiveMutation.mutate(
        { projectId },
        {
          onSuccess: () => {
            if (activeSpaceId === projectId) {
              setPersonalSpace();
            }
            router.push('/home');
          },
        },
      );
    }
  }, [projectId, isArchived, restoreMutation, archiveMutation, activeSpaceId, setPersonalSpace, router]);

  const deleteProj = useCallback(() => {
    deleteMutation.mutate(
      { projectId },
      {
        onSuccess: () => {
          if (activeSpaceId === projectId) {
            setPersonalSpace();
          }
          router.push('/home');
        },
      },
    );
  }, [projectId, deleteMutation, router, activeSpaceId, setPersonalSpace]);

  return {
    project,
    isLoading,
    isError,
    // React Hook Form instance & bindings
    form,
    control,
    register,
    handleSubmit,
    errors: formState.errors,
    // Fields
    name,
    setName,
    identifier,
    setIdentifier,
    description,
    setDescription,
    institution,
    setInstitution,
    researchField,
    setResearchField,
    status,
    setStatus,
    priority,
    setPriority,
    startDate,
    setStartDate,
    targetDate,
    setTargetDate,
    lead: project?.lead || project?.createdBy,
    avatar,
    cover,
    isPrivate,
    setIsPrivate,
    isArchived,
    createdAt: project?.createdAt,
    // Actions
    hasChanges: formState.isDirty,
    save,
    discard,
    isSaving: updateMutation.isPending,
    isUploading,
    handleSelectAvatar,
    handleSelectCover,
    handleUploadCustomCover,
    toggleArchive,
    deleteProj,
    isDeleting: deleteMutation.isPending || archiveMutation.isPending || restoreMutation.isPending,
  };
}
