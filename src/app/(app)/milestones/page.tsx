import type { Metadata } from 'next';
import PersonalMilestonesPage from '@/features/projects/personal/pages/PersonalMilestonesPage';

export const metadata: Metadata = {
  title: 'Milestones',
  description: 'Track upcoming milestones and deadlines across your research projects.',
};

export default function PersonalMilestonesRoute() {
  return <PersonalMilestonesPage />;
}
