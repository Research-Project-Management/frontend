import { redirect } from 'next/navigation';

/** Compatibility alias. Writing is the canonical user-facing route. */
export default async function LegacyProjectPageDetail({
  params,
}: {
  params: Promise<{ projectId: string; pageId: string }>;
}) {
  const { projectId, pageId } = await params;
  redirect(`/projects/${encodeURIComponent(projectId)}/writing/${encodeURIComponent(pageId)}`);
}
