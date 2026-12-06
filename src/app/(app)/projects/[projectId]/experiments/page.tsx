import { ExperimentsPage } from '@/features/experiments';

export default async function ProjectExperimentsRoutePage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  return <ExperimentsPage projectId={projectId} />;
}
