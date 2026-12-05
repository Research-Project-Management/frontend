import type { Metadata } from 'next';
import ReaderPage from '@/features/library/subsystems/reader/ui/ReaderPage';

export const metadata: Metadata = { title: 'Paper Reader · Library' };

export default async function LibraryPaperPage({
  params,
}: {
  params: Promise<{ paperId: string }>;
}) {
  const resolvedParams = await params;
  return <ReaderPage paperId={resolvedParams.paperId} />;
}
