'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSpaceStore } from '@/features/shell/store/space.store';

export default function ProjectsRedirectRoute() {
  const router = useRouter();
  const activeSpace = useSpaceStore((s) => s.activeSpace);

  useEffect(() => {
    if (activeSpace.type === 'project' && activeSpace.spaceId) {
      router.replace(`/projects/${activeSpace.spaceId}/overview`);
      return;
    }
    router.replace('/home');
  }, [activeSpace.type, activeSpace.spaceId, router]);

  return null;
}
