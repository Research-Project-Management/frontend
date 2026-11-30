'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { SlidersHorizontal } from 'lucide-react';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { PageLayout, PageContent } from '@/shared/components/layout/PageLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { PlaneErrorState } from '@/shared/components/ui/PlaneErrorState';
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
    isLoading,
    isError,
    // Fields
    name,
    setName,
    identifier,
    setIdentifier,
    description,
    setDescription,
    avatar,
    cover,
    isPrivate,
    setIsPrivate,
    priority,
    setPriority,
    startDate,
    setStartDate,
    targetDate,
    setTargetDate,
    institution,
    setInstitution,
    researchField,
    setResearchField,
    lead,
    isArchived,
    createdAt,
    // Actions
    hasChanges,
    save,
    errors,
    isSaving,
    isUploading,
    handleSelectAvatar,
    handleSelectCover,
    handleUploadCustomCover,
    toggleArchive,
    deleteProj,
    isDeleting,
  } = useGeneral(projectId);

  if (isLoading) {
    return (
      <PageLayout>
        <PageHeader title="General" icon={SlidersHorizontal} />
        <PageContent maxWidth="lg">
          <div className="space-y-6">
            <Skeleton className="h-44 w-full rounded-md" />
            <Skeleton className="h-10 w-full rounded-md" />
            <Skeleton className="h-28 w-full rounded-md" />
            <Skeleton className="h-10 w-full rounded-md" />
          </div>
        </PageContent>
      </PageLayout>
    );
  }

  if (isError || !project) {
    return (
      <PageLayout>
        <PageHeader title="General" icon={SlidersHorizontal} />
        <PageContent maxWidth="lg">
          <PlaneErrorState
            title="Unable to load project details"
            description="Could not fetch project settings."
          />
        </PageContent>
      </PageLayout>
    );
  }

  return (
    <PageLayout>
      <PageHeader title="General" icon={SlidersHorizontal} />
      <PageContent maxWidth="lg">
        <div className="space-y-6">
          {/* ── Visual Banner & Icon ── */}
          <GeneralBanner
            name={name}
            identifier={identifier}
            isPrivate={isPrivate}
            avatar={avatar}
            cover={cover}
            isUploading={isUploading}
            onSelectAvatar={handleSelectAvatar}
            onSelectCover={handleSelectCover}
            onUploadCustomCover={handleUploadCustomCover}
          />

          {/* ── Core Details Form & Update Action ── */}
          <GeneralDetails
            projectId={projectId}
            name={name}
            identifier={identifier}
            description={description}
            institution={institution}
            researchField={researchField}
            createdAt={createdAt}
            priority={priority}
            startDate={startDate}
            targetDate={targetDate}
            lead={lead}
            isSaving={isSaving}
            hasChanges={hasChanges}
            errors={errors}
            onNameChange={setName}
            onIdentifierChange={setIdentifier}
            onDescriptionChange={setDescription}
            onInstitutionChange={setInstitution}
            onResearchFieldChange={setResearchField}
            onPriorityChange={setPriority}
            onStartDateChange={setStartDate}
            onTargetDateChange={setTargetDate}
            onSubmit={save}
          />

          {/* ── Danger Zone: Archive & Delete ── */}
          <GeneralDanger
            projectName={project?.name || name}
            isArchived={isArchived}
            onToggleArchive={toggleArchive}
            onDeleteProject={deleteProj}
            isDeleting={isDeleting}
          />
        </div>
      </PageContent>
    </PageLayout>
  );
}
