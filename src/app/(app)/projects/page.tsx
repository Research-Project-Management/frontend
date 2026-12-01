'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useWorkspaceContextStore } from '@/features/shell/store/workspace-context.store';

export default function ProjectsRedirectRoute() {
  const router = useRouter();
  const activeSpace = useWorkspaceContextStore((s) => s.activeSpace);

  useEffect(() => {
    if (activeSpace.type === 'project' && activeSpace.projectId) {
      router.replace(`/projects/${activeSpace.projectId}/overview`);
      return;
    }
    router.replace('/home');
  }, [activeSpace.type, activeSpace.projectId, router]);

  return null;
}
