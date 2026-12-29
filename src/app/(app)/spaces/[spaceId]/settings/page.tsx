import { redirect } from 'next/navigation';

interface ProjectSettingsRootPageProps {
  params: Promise<{ spaceId: string }>;
}

export default async function ProjectSettingsRootPage({
  params,
}: ProjectSettingsRootPageProps) {
  const { spaceId } = await params;
  redirect(`/spaces/${encodeURIComponent(spaceId)}/settings/general`);
}
