import type { Metadata } from 'next';
import WorkItemTrashPage from '@/features/projects/project-id/archives/pages/WorkItemTrashPage';

export const metadata: Metadata = { title: 'Work item trash' };

export default function Page() {
  return <WorkItemTrashPage />;
}
