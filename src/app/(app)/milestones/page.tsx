export const dynamic = 'force-dynamic';
import type { Metadata } from 'next';
import MilestonesPage from '@/features/projects/project-id/milestones/pages/MilestonesPage';

export const metadata: Metadata = {
  title: 'Milestones',
  description: 'Track upcoming personal milestones and deadlines.',
};

export default function PersonalMilestonesRoute() {
  return <MilestonesPage spaceId="personal" />;
}
