import type { Metadata } from 'next';
import ProjectAnalyticsPage from '@/features/projects/project-id/analytics/pages/ProjectAnalyticsPage';

export const metadata: Metadata = {
  title: 'Analytics',
  description: 'Project progress, execution, and research output insights.',
};

export default function ProjectAnalyticsRoute() {
  return <ProjectAnalyticsPage />;
}
