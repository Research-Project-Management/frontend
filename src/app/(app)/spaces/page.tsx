'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSpaceStore } from '@/features/shell/store/space.store';
import { useProjectsQuery } from '@/features/projects/shell/hooks/use-project';

export default function ProjectsRedirectRoute() {
  const router = useRouter();
  const activeSpace = useSpaceStore((s) => s.activeSpace);
  const setProjectSpace = useSpaceStore((s) => s.setProjectSpace);
  const { projects = [], isLoading: isProjectsLoading } = useProjectsQuery();
  const [hydrated, setHydrated] = useState(
    () => typeof window !== 'undefined' && Boolean(useSpaceStore.persist?.hasHydrated?.()),
  );

  useEffect(() => {
    const persistApi = useSpaceStore.persist;
    if (!persistApi || persistApi.hasHydrated()) {
      setHydrated(true);
      return undefined;
    }
    return persistApi.onFinishHydration(() => {
      setHydrated(true);
    });
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (activeSpace.type === 'project' && activeSpace.spaceId) {
      router.replace(`/spaces/${encodeURIComponent(activeSpace.spaceId)}/overview`);
      return;
    }
    if (isProjectsLoading) return;

    const activeProjects = projects.filter((p) => !p.isArchived);
    if (activeProjects.length > 0) {
      const first = activeProjects[0];
      setProjectSpace({
        spaceId: first.spaceId,
        name: first.name,
        avatar: first.avatar ?? null,
      });
      router.replace(`/spaces/${encodeURIComponent(first.spaceId)}/overview`);
      return;
    }

    router.replace('/home?createProject=1');
  }, [
    hydrated,
    activeSpace.type,
    activeSpace.spaceId,
    isProjectsLoading,
    projects,
    setProjectSpace,
    router,
  ]);

  return null;
}
