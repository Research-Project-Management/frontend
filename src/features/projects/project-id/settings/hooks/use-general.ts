'use client';

import { useEffect, useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';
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
  type ProjectGeneralFormValues,
} from '../schemas/general.schema';
import {
  RESEARCH_DOMAIN_IDS,
  type ProjectResearchProfile,
  type ResearchDomainId,
  type ResearchSubfield,
} from '../../../../projects/shell/types/research.types';
import { fetchResearchDomainOptions } from '../services/research-taxonomy.service';
import { hasProjectPermission, PROJECT_PERMISSION } from '@/features/projects/shell/utils/project-permission.util';

function readResearchProfile(settings: Record<string, unknown>): ProjectResearchProfile {
  const raw = settings.researchProfile;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    const legacyField = typeof settings.researchField === 'string' ? settings.researchField.trim() : '';
    return {
      domains: [],
      subfields: legacyField
        ? [{ scheme: 'custom', code: 'legacy', label: legacyField }]
        : [],
    };
  }
  const profile = raw as Record<string, unknown>;
  const domains = Array.isArray(profile.domains)
    ? profile.domains.filter((value): value is ResearchDomainId =>
        typeof value === 'string' && RESEARCH_DOMAIN_IDS.includes(value as ResearchDomainId),
      )
    : [];
  const subfields = Array.isArray(profile.subfields)
    ? profile.subfields.filter((value): value is ResearchSubfield => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
        const item = value as Record<string, unknown>;
        return (
          (item.scheme === 'acm' || item.scheme === 'arxiv' || item.scheme === 'custom') &&
          typeof item.code === 'string' &&
          typeof item.label === 'string' &&
          (item.domainId === undefined ||
            (typeof item.domainId === 'string' &&
              RESEARCH_DOMAIN_IDS.includes(item.domainId as ResearchDomainId)))
        );
      })
    : [];
  return { domains, subfields };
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
  const researchDomainsQuery = useQuery({
    queryKey: ['project-research-domains'],
    queryFn: () => fetchResearchDomainOptions(projectId),
    enabled: Boolean(projectId),
    staleTime: Infinity,
  });

  const [isUploading, setIsUploading] = useState(false);

  const form = useForm<ProjectGeneralFormValues>({
    resolver: zodResolver(projectGeneralSchema),
    defaultValues: {
      name: '',
      identifier: '',
      description: '',
      institution: '',
      researchDomains: [],
      researchSubfields: [],
      priority: 'none',
      startDate: null,
      targetDate: null,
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
      const researchProfile = readResearchProfile(settings);
      reset({
        name: project.name || '',
        identifier: project.identifier || project.key || '',
        description: project.description || '',
        institution: project.institution || '',
        researchDomains: researchProfile.domains,
        researchSubfields: researchProfile.subfields,
        avatar: project.avatar || null,
        cover: project.cover || project.coverImage || null,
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
  const researchDomains = useWatch({ control, name: 'researchDomains' }) ?? [];
  const researchSubfields = useWatch({ control, name: 'researchSubfields' }) ?? [];
  const priority = useWatch({ control, name: 'priority' }) ?? 'none';
  const startDate = useWatch({ control, name: 'startDate' }) ?? null;
  const targetDate = useWatch({ control, name: 'targetDate' }) ?? null;
  const avatar = useWatch({ control, name: 'avatar' }) ?? null;
  const cover = useWatch({ control, name: 'cover' }) ?? null;

  const onValidSave = useCallback(
    (values: ProjectGeneralFormValues) => {
      const safeCover =
        values.cover && !values.cover.startsWith('blob:') ? values.cover : undefined;
      const safeAvatar =
        values.avatar && !values.avatar.startsWith('blob:') ? values.avatar : undefined;
      const existingSettings = (project?.settings as Record<string, unknown> | undefined) || {};
      const newSettings = Object.fromEntries(
        Object.entries(existingSettings).filter(
          ([key]) => !['identifier', 'cover', 'isPrivate', 'leadId'].includes(key),
        ),
      );
      newSettings.researchProfile = {
        domains: values.researchDomains,
        subfields: values.researchSubfields,
      } satisfies ProjectResearchProfile;
      delete newSettings.researchField;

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
      identifier: project.identifier || project.key || '',
      description: project.description || '',
      institution: project.institution || '',
      researchDomains: readResearchProfile(settings).domains,
      researchSubfields: readResearchProfile(settings).subfields,
      avatar: project.avatar || null,
      cover: project.cover || project.coverImage || null,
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

  const setResearchDomains = useCallback(
    (val: ResearchDomainId[]) => {
      setValue('researchDomains', val, { shouldDirty: true, shouldValidate: true });
      const validSubfields = researchSubfields.filter(
        (subfield) => !subfield.domainId || val.includes(subfield.domainId),
      );
      setValue('researchSubfields', validSubfields, { shouldDirty: true, shouldValidate: true });
    },
    [researchSubfields, setValue]
  );

  const setResearchSubfields = useCallback(
    (val: ProjectGeneralFormValues['researchSubfields']) =>
      setValue('researchSubfields', val, { shouldDirty: true, shouldValidate: true }),
    [setValue],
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
    canEdit: hasProjectPermission(project?.permissions, PROJECT_PERMISSION.PROJECT_UPDATE),
    canDelete: hasProjectPermission(project?.permissions, 'project:delete'),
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
    researchDomains,
    setResearchDomains,
    researchSubfields,
    setResearchSubfields,
    researchDomainOptions: researchDomainsQuery.data ?? [],
    isResearchDomainsLoading: researchDomainsQuery.isLoading,
    priority,
    setPriority,
    startDate,
    setStartDate,
    targetDate,
    setTargetDate,
    lead: project?.lead,
    avatar,
    cover,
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
