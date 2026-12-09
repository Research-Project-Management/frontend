'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { Archive, Flag, FlaskConical, LayoutGrid, MessageSquare } from 'lucide-react';
import { WorkItemsIcon } from '@/shared/components/icons';
import { PageLayout, PageContent } from '@/shared/components/layout/PageLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import { Item } from '../components/module/Item';
import { useModules } from '../hooks/use-module';
import type { ModuleDef } from '../types/module.types';

// ── Module Registry ───────────────────────────────────────────────────────────

const MODULES: ModuleDef[] = [
  {
    id: 'work-items',
    label: 'Work items',
    desc: 'Track tasks, issues, and deliverables',
    icon: WorkItemsIcon,
    locked: true,
  },
  {
    id: 'milestones',
    label: 'Milestones',
    desc: 'Group work into phases and target dates',
    icon: Flag,
  },
  {
    id: 'chat',
    label: 'Chat',
    desc: 'Real-time channels for team discussion',
    icon: MessageSquare,
  },
  {
    id: 'experiments',
    label: 'Labs',
    desc: 'Run experiments, benchmarks, and datasets',
    icon: FlaskConical,
  },
  {
    id: 'archives',
    label: 'Archives',
    desc: 'Store completed work items and pages',
    icon: Archive,
  },
];

// ── Page ───────────────────────────────────────────────────────────────────────

export default function ModulesPage() {
  const { projectId } = useParams() as { projectId: string };
  const { active, toggle, isSaving, isLoading, isError, project } =
    useModules(projectId);

  if (isLoading) {
    return (
      <PageLayout>
        <PageHeader title="Modules" icon={LayoutGrid} />
        <PageContent maxWidth="lg">
          <Skeleton className="h-64 w-full rounded-md motion-reduce:animate-none" />
        </PageContent>
      </PageLayout>
    );
  }

  if (isError || !project) {
    return (
      <PageLayout>
        <PageHeader title="Modules" icon={LayoutGrid} />
        <PageContent maxWidth="lg">
          <WorkspaceErrorState
            title="Unable to load project modules"
            description="Could not fetch project modules."
          />
        </PageContent>
      </PageLayout>
    );
  }

  return (
    <PageLayout>
      <PageHeader title="Modules" icon={LayoutGrid} />
      <PageContent maxWidth="lg">
        {/* Module Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {MODULES.map((mod) => (
            <Item
              key={mod.id}
              mod={mod}
              active={active.includes(mod.id)}
              disabled={isSaving}
              onToggle={() => toggle(mod.id)}
            />
          ))}
        </div>
      </PageContent>
    </PageLayout>
  );
}
