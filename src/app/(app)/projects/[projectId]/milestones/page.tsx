import type { Metadata } from 'next';
import { MilestonesPage } from '@/features/projects/project-id/milestones/pages/MilestonesPage';

export const metadata: Metadata = {
  title: 'Milestones',
  description: 'Track research milestones and target submission dates',
};

export default function MilestonesRoutePage() {
  return <MilestonesPage />;
}
