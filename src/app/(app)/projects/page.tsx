'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSpaceStore } from '@/features/shell/store/space.store';

export default function ProjectsRedirectRoute() {
  const router = useRouter();
  const activeSpace = useSpaceStore((s) => s.activeSpace);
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
      router.replace(`/projects/${activeSpace.spaceId}/overview`);
      return;
    }
    router.replace('/home');
  }, [hydrated, activeSpace.type, activeSpace.spaceId, router]);

  return null;
}
