import { ExperimentsPage } from '@/features/experiments';

export default async function ProjectExperimentsRoutePage({
  params,
}: {
  params: Promise<{ spaceId: string }>;
}) {
  const { spaceId } = await params;
  return <ExperimentsPage spaceId={spaceId} />;
}
