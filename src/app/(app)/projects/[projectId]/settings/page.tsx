import { redirect } from 'next/navigation';

interface ProjectSettingsRootPageProps {
  params: Promise<{ projectId: string }>;
}

export default async function ProjectSettingsRootPage({
  params,
}: ProjectSettingsRootPageProps) {
  const { projectId } = await params;
  redirect(`/projects/${encodeURIComponent(projectId)}/settings/general`);
}
