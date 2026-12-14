import type { Metadata } from 'next';
import ProjectActivityPage from '@/features/projects/project-id/activity/pages/ProjectActivityPage';

export const metadata: Metadata = {
  title: 'Activity',
  description: 'Project activity stream, audit history, and filterable feed.',
};

export default function ProjectActivityRoute() {
  return <ProjectActivityPage />;
}
