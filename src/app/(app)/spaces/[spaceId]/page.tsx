import { redirect } from 'next/navigation';

interface ProjectRootPageProps {
  params: Promise<{ spaceId: string }>;
}

export default async function ProjectRootPage({ params }: ProjectRootPageProps) {
  const { spaceId } = await params;
  redirect(`/spaces/${encodeURIComponent(spaceId)}/overview`);
}

