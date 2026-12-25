import type { Metadata } from 'next';
import { ProjectArchivesPage } from '@/features/projects/project-id/archives/pages/ProjectArchivesPage';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Archived Work Items' };

export default function PersonalWorkItemArchivesPage() {
  return <ProjectArchivesPage spaceId="personal" />;
}
