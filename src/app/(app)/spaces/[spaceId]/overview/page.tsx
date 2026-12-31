import type { Metadata } from 'next';
import { ProjectOverviewPage } from '@/features/projects/project-id/overview/pages/ProjectOverviewPage';

export const metadata: Metadata = {
  title: 'Overview',
  description: 'Aggregated mission control and snapshot of the project',
};

// Project IDs are created at runtime; this route must never be restricted to
// a build-time parameter list.
export const dynamic = 'force-dynamic';
export const dynamicParams = true;

export default function OverviewRoutePage() {
  return <ProjectOverviewPage />;
}
