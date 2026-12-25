export const dynamic = 'force-dynamic';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import WorkItemPage from '@/features/projects/project-id/work-items/pages/WorkItemPage';

export const metadata: Metadata = {
  title: 'Work Items',
  description: 'Manage your personal work items.',
};

export default function PersonalWorkItemsRoute() {
  return (
    <Suspense fallback={null}>
      <WorkItemPage spaceId="personal" />
    </Suspense>
  );
}
