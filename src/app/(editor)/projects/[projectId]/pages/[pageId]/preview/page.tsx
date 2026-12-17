import { redirect } from 'next/navigation';

export default async function LegacyProjectPdfPreview({
  params,
}: { params: Promise<{ projectId: string; pageId: string }> }) {
  const { projectId, pageId } = await params;
  redirect(`/projects/${encodeURIComponent(projectId)}/writing/${encodeURIComponent(pageId)}/preview`);
}
