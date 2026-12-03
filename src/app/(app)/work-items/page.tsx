import type { Metadata } from 'next';
import PersonalWorkItemsPage from '@/features/projects/personal/pages/PersonalWorkItemsPage';

export const metadata: Metadata = {
  title: 'Work Items',
  description: 'Manage work items across your research projects.',
};

export default function PersonalWorkItemsRoute() {
  return <PersonalWorkItemsPage />;
}
