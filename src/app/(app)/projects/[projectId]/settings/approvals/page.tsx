import type { Metadata } from 'next';
import ApprovalPage from '@/features/projects/project-id/settings/pages/ApprovalPage';

export const metadata: Metadata = { title: 'Approvals · Project Settings' };

export default function Page() {
  return <ApprovalPage />;
}
