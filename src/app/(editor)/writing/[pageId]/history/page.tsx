import type { Metadata } from 'next';
import { HistoryPage } from '@/features/editor/subsystems/history';

export const metadata: Metadata = { title: 'Writing History' };

export default function PersonalWritingHistory() {
  return <HistoryPage />;
}
