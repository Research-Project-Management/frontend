import type { Metadata } from 'next';
import CloseoutPage from '@/features/projects/project-id/settings/pages/CloseoutPage';

export const metadata: Metadata = { title: 'Closeout · Project' };

export default function Page() {
  return <CloseoutPage />;
}
