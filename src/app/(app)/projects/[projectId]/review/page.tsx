import type { Metadata } from 'next';
import ProjectReviewPage from '@/features/projects/project-id/review/pages/ProjectReviewPage';

export const metadata: Metadata = { title: 'Review · Project' };

export default function Page() {
  return <ProjectReviewPage />;
}
