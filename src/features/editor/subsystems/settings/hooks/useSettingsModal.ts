/**
 * useSettingsModal.ts
 *
 * State and actions for SettingsModal (active section, main document, and cache clearing).
 */

import { useState, useMemo, useEffect } from 'react';
import { useParams, usePathname } from 'next/navigation';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useQuery } from '@tanstack/react-query';
import { resolveEditorScopeFromState } from '@/features/editor/core/coordinator/editor-scope';
import { useSettingsStore } from '@/features/editor/core/store/settings.store';
import { usePageStore } from '@/features/editor/core/store/editor.store';
import { editorCommandBus } from '@/features/editor/core/bus/command-bus';
import { filesQuery, pageQuery } from '@/features/editor/core/queries/document.queries';
import { usePageActions } from '@/features/editor/core/queries/usePageActions';
import { normalizeVirtualPath } from '@/features/editor/domain/document/document-naming';
import { isPersonalSpaceRoute } from '@/features/shell/lib/space-routing';

export type SettingsView = 'compiler' | 'editor' | 'github' | 'dictionary';

export function useSettingsModal() {
  const params = useParams<{ pageId?: string; projectId?: string }>();
  const pathname = usePathname();
  const { user } = useAuth();
  const isPersonalRoute = isPersonalSpaceRoute(pathname) || !params?.projectId;
  const scopeOverrides = {
    spaceKind: isPersonalRoute ? ('personal' as const) : undefined,
    spaceId: isPersonalRoute ? user?.id : undefined,
    projectId: isPersonalRoute ? undefined : params?.projectId,
  };
  const currentPage = usePageStore((s) => s.currentPage);
  const pageId = usePageStore(
    (s) =>
      resolveEditorScopeFromState(s, { ...scopeOverrides, pageId: params?.pageId }).rootPageId,
  );
  const projectId = usePageStore(
    (s) =>
      resolveEditorScopeFromState(s, { ...scopeOverrides, pageId: params?.pageId }).projectId,
  );
  const spaceId = usePageStore((s) => {
    const scope = resolveEditorScopeFromState(s, { ...scopeOverrides, pageId: params?.pageId });
    return scope.spaceId || (scope.rootPageId ? scope.routeSpaceParam : '');
  });
  const projectTitle = currentPage?.title || 'page';

  const open = useSettingsStore((s) => s.settingsPanelOpen);
  const setOpen = useSettingsStore((s) => s.setSettingsPanelOpen);
  const settingsActiveTab = useSettingsStore((s) => s.settingsActiveTab);
  const setSettingsActiveTab = useSettingsStore((s) => s.setSettingsActiveTab);
  const storeMainFilePath = usePageStore((s) => s.mainFilePath);
  const setMainDocument = usePageStore((s) => s.setMainDocument);

  const resolveTabView = (tab?: string | null): SettingsView =>
    tab === 'github' || tab === 'dictionary' || tab === 'editor' ? tab : 'compiler';

  const [activeView, setActiveView] = useState<SettingsView>(() =>
    open ? resolveTabView(settingsActiveTab) : 'compiler',
  );
  const viewSyncKey = `${open}:${settingsActiveTab}`;
  const [prevViewSyncKey, setPrevViewSyncKey] = useState(viewSyncKey);
  if (viewSyncKey !== prevViewSyncKey) {
    setPrevViewSyncKey(viewSyncKey);
    setActiveView(open ? resolveTabView(settingsActiveTab) : 'compiler');
  }

  useEffect(() => {
    const unsub = editorCommandBus.subscribe('dialog:open', (cmd) => {
      if (cmd.dialog === 'project-settings') {
        const target = cmd.payload?.view || cmd.payload?.initialTab || 'compiler';
        if (
          target === 'github' ||
          target === 'dictionary' ||
          target === 'editor'
        ) {
          setActiveView(target);
          setSettingsActiveTab(target);
        } else {
          setActiveView('compiler');
          setSettingsActiveTab('compiler');
        }
        setOpen(true);
      }
    });
    return unsub;
  }, [setSettingsActiveTab, setOpen]);

  const { data: projectFiles } = useQuery({
    ...filesQuery(pageId ?? projectId),
    enabled: Boolean((pageId || projectId) && open),
  });

  const { data: parentPage } = useQuery({
    ...pageQuery(pageId ?? ''),
    enabled: Boolean(pageId && open),
  });

  const { setMainFile: setMainFileMutation } = usePageActions();

  const selectView = (view: SettingsView) => {
    setActiveView(view);
    setSettingsActiveTab(view);
  };

  const handleMainFileChange = (newMainFileName: string) => {
    const normalizedNewMain = normalizeVirtualPath(newMainFileName) || newMainFileName;
    const { mainFilePath: prevMainFilePath, rootDocId: prevRootDocId } =
      usePageStore.getState();
    const filesList = (projectFiles || []) as Array<{
      id: string;
      docId?: string | null;
      title?: string;
      name?: string;
      filename?: string;
      path?: string;
    }>;
    const targetFile = filesList.find(
      (f) =>
        normalizeVirtualPath(f.path || f.title || f.name || f.filename || '') ===
        normalizedNewMain,
    );
    const optimisticRootDocId =
      targetFile?.docId || targetFile?.id || parentPage?.id || prevRootDocId;
    setMainDocument({
      rootDocId: optimisticRootDocId,
      mainFilePath: normalizedNewMain,
    });
    const onError = () => {
      setMainDocument({
        rootDocId: prevRootDocId,
        mainFilePath: prevMainFilePath,
      });
    };
    if (targetFile && (pageId || projectId)) {
      setMainFileMutation.mutate(
        {
          pageId: pageId || projectId,
          fileId: targetFile.docId || targetFile.id,
          projectId: projectId || undefined,
        },
        { onError },
      );
    } else if (
      (pageId || projectId) &&
      parentPage &&
      (normalizeVirtualPath(parentPage.path || parentPage.title || '') === normalizedNewMain ||
        normalizedNewMain === 'main.tex')
    ) {
      setMainFileMutation.mutate(
        {
          pageId: pageId || projectId,
          fileId: parentPage.id,
          projectId: projectId || undefined,
        },
        { onError },
      );
    }
  };

  const texFiles = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const addTexCandidate = (raw?: string | null) => {
      if (typeof raw !== 'string') return;
      const clean = normalizeVirtualPath(raw);
      if (clean && /\.(tex|ltx|rtex|rnw)$/i.test(clean) && !seen.has(clean)) {
        seen.add(clean);
        list.push(clean);
      }
    };
    addTexCandidate(storeMainFilePath);
    if (projectFiles && Array.isArray(projectFiles)) {
      (
        projectFiles as Array<{
          title?: string;
          name?: string;
          filename?: string;
          path?: string;
        }>
      ).forEach((f) => {
        addTexCandidate(f.path || f.title || f.name || f.filename);
      });
    }
    if (list.length === 0 && (parentPage?.path || parentPage?.title)) {
      const fallbackRaw = normalizeVirtualPath(parentPage.path || parentPage.title || '');
      if (fallbackRaw) {
        addTexCandidate(
          fallbackRaw.toLowerCase().endsWith('.tex') ? fallbackRaw : `${fallbackRaw}.tex`,
        );
      }
    }
    if (list.length === 0) list.push('main.tex');
    return list;
  }, [storeMainFilePath, parentPage, projectFiles]);

  return {
    pageId: pageId || projectId,
    projectId,
    spaceId,
    pageTitle: projectTitle,
    open,
    setOpen,
    activeView,
    selectView,
    texFiles,
    handleMainFileChange,
  };
}
