import type { Metadata } from 'next';
import StatePage from '@/features/projects/project-id/settings/pages/StatePage';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'States · Personal Settings' };

export default function PersonalWorkItemStatesPage() {
  return <StatePage spaceId="personal" />;
}
