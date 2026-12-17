import { redirect } from 'next/navigation';

/** Compatibility alias. Writing is the canonical user-facing route. */
export default async function LegacyPersonalPageEditor({
  params,
}: {
  params: Promise<{ pageId: string }>;
}) {
  const { pageId } = await params;
  redirect(`/writing/${encodeURIComponent(pageId)}`);
}
