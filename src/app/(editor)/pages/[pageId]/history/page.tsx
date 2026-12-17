import { redirect } from 'next/navigation';

export default async function LegacyPersonalPageHistory({
  params,
}: { params: Promise<{ pageId: string }> }) {
  const { pageId } = await params;
  redirect(`/writing/${encodeURIComponent(pageId)}/history`);
}
