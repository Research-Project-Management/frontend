import { redirect } from 'next/navigation';

/** Preserve older Reader deep links while keeping one canonical route. */
export default async function LegacyReaderPaperPage({
  params,
}: {
  params: Promise<{ paperId: string }>;
}) {
  const { paperId } = await params;
  redirect(`/library/papers/${encodeURIComponent(paperId)}`);
}
