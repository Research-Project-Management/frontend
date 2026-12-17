import { redirect } from 'next/navigation';

/** Compatibility alias. Writing is the canonical user-facing route. */
export default async function LegacyProjectPagesRoute({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  redirect(`/projects/${encodeURIComponent(projectId)}/writing`);
}
