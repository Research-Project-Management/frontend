'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useProjectDetails, useUpdateProject } from './use-project';
import { toast } from 'sonner';

/** Persists project module visibility from the Project Sidebar. */
export function useProjectModules(projectId: string) {
  const { project, isLoading, isError } = useProjectDetails(projectId);
  const updateMutation = useUpdateProject();

  const defaultModules = useMemo(
    () => ['work-items', 'milestones', 'pages', 'chat'],
    [],
  );

  const serverModules = useMemo(() => {
    const raw = project?.modules;
    if (!raw || raw.length === 0) return defaultModules;

    const normalized = raw.map((module) => String(module).toLowerCase().replace(/_/g, '-'));
    return normalized.filter(
      (module) =>
        module !== 'overview' &&
        module !== 'stickies' &&
        module !== 'settings' &&
        module !== 'analytics',
    );
  }, [defaultModules, project?.modules]);

  const serverModulesKey = serverModules.join(',');
  const [active, setActive] = useState<string[]>([]);

  useEffect(() => {
    if (serverModules.length > 0) setActive(serverModules);
  }, [serverModulesKey, serverModules]);

  const toggle = useCallback(
    (id: string) => {
      setActive((previous) => {
        const isEnabling = !previous.includes(id);
        const next = isEnabling
          ? [...previous, id]
          : previous.filter((module) => module !== id);

        if (id === 'chat' && isEnabling) {
          import('@/features/chat/services/chat.service').then(({ chatService }) => {
            chatService.enableProjectChat(projectId).catch((_error) => {
              // Chat provisioning is retried when the project chat is opened.
            });
          });
        }

        updateMutation.mutate(
          { projectId, modules: Array.from(new Set(['overview', 'work-items', ...next])) },
          {
            onError: () => {
              setActive(previous);
              toast.error('Failed to update modules', { id: 'sidebar-module-update' });
            },
          },
        );
        return next;
      });
    },
    [projectId, updateMutation],
  );

  return {
    active,
    toggle,
    isSaving: updateMutation.isPending,
    isLoading,
    isError,
    project,
  };
}
