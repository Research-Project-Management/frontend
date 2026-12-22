'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { SlidersHorizontal } from 'lucide-react';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { PageLayout, PageContent } from '@/shared/components/layout/PageLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import { GeneralBanner } from '../components/general/Banner';
import { GeneralDetails } from '../components/general/Details';
import { GeneralDanger } from '../components/general/Danger';
import { useGeneral } from '../hooks/use-general';

export default function GeneralPage() {
  const { projectId } = useParams<{
    projectId: string;
  }>();

  const {
    project,
    canEdit,
    canDelete,
    isLoading,
    isError,
    name,
    setName,
    identifier,
    setIdentifier,
    description,
    setDescription,
    avatar,
    cover,
    priority,
    setPriority,
    startDate,
    setStartDate,
    targetDate,
    setTargetDate,
    institution,
    setInstitution,
    researchDomains,
    setResearchDomains,
    researchSubfields,
    setResearchSubfields,
    researchDomainOptions,
    isResearchDomainsLoading,
    lead,
    isArchived,
    createdAt,
    hasChanges,
    save,
    discard,
    errors,
    isSaving,
    isUploading,
    handleSelectAvatar,
    handleSelectCover,
    handleUploadCustomCover,
    deleteProj,
    isDeleting,
  } = useGeneral(projectId);

  if (isLoading) {
    return (
      <PageLayout>
        <PageHeader title="General" icon={SlidersHorizontal} />
        <PageContent maxWidth="md">
          <div className="space-y-6">
            <Skeleton className="h-48 w-full rounded-lg" />
            <Skeleton className="h-9 w-full rounded-md" />
            <Skeleton className="h-24 w-full rounded-md" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <Skeleton className="h-9 w-full rounded-md" />
              <Skeleton className="h-9 w-full rounded-md" />
            </div>
          </div>
        </PageContent>
      </PageLayout>
    );
  }

  if (isError || !project) {
    return (
      <PageLayout>
        <PageHeader title="General" icon={SlidersHorizontal} />
        <PageContent maxWidth="md">
          <WorkspaceErrorState
            title="Unable to load settings"
            description="Could not fetch project settings."
          />
        </PageContent>
      </PageLayout>
    );
  }

  return (
    <PageLayout>
      <PageHeader title="General" icon={SlidersHorizontal} />
      <PageContent maxWidth="md">
        <div className="space-y-6 pb-8">
          <GeneralBanner
            name={name}
            identifier={identifier}
            avatar={avatar}
            cover={cover}
            isArchived={isArchived}
            canEdit={canEdit}
            isUploading={isUploading}
            onSelectAvatar={handleSelectAvatar}
            onSelectCover={handleSelectCover}
            onUploadCustomCover={handleUploadCustomCover}
          />

          <GeneralDetails
            projectId={projectId}
            name={name}
            identifier={identifier}
            description={description}
            institution={institution}
            researchDomains={researchDomains}
            researchSubfields={researchSubfields}
            researchDomainOptions={researchDomainOptions}
            isResearchDomainsLoading={isResearchDomainsLoading}
            createdAt={createdAt}
            priority={priority}
            startDate={startDate}
            targetDate={targetDate}
            lead={lead}
            isSaving={isSaving}
            canEdit={canEdit}
            hasChanges={hasChanges}
            errors={errors}
            onNameChange={setName}
            onIdentifierChange={setIdentifier}
            onDescriptionChange={setDescription}
            onInstitutionChange={setInstitution}
            onResearchDomainsChange={setResearchDomains}
            onResearchSubfieldsChange={setResearchSubfields}
            onPriorityChange={setPriority}
            onStartDateChange={setStartDate}
            onTargetDateChange={setTargetDate}
            onDiscard={discard}
            onSubmit={save}
          />

          <GeneralDanger
            projectName={project?.name || name}
            onDeleteProject={deleteProj}
            canDelete={canDelete}
            isDeleting={isDeleting}
          />
        </div>
      </PageContent>
    </PageLayout>
  );
}
