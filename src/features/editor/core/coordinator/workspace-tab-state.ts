import { useWorkspaceStore } from '@/features/editor/core/store/workspace.store';

export function clearWorkspaceTabDirty(fileId: string, projectId?: string): void {
  const wsState = useWorkspaceStore.getState();
  const scopes = projectId
    ? [projectId, ...Object.keys(wsState.tabsByProject)]
    : Object.keys(wsState.tabsByProject);
  const visited = new Set<string>();
  for (const scope of scopes) {
    if (!scope || visited.has(scope)) continue;
    visited.add(scope);
    if (wsState.tabsByProject[scope]?.some((tab) => tab.id === fileId && tab.isDirty)) {
      wsState.markTabDirty(scope, fileId, false);
    }
  }
}
