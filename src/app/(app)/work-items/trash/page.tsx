export const dynamic = 'force-dynamic';
import type { Metadata } from 'next';
import WorkItemTrashPage from '@/features/projects/project-id/archives/pages/WorkItemTrashPage';

export const metadata: Metadata = { title: 'Work Item Trash' };

export default function PersonalWorkItemTrashPage() {
  return <WorkItemTrashPage spaceId="personal" />;
}
