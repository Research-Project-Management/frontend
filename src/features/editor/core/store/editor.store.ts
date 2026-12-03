/**
 * editor.store.ts
 *
 * Store for current active document, active file, project context, and file hierarchy.
 * Zero mutable refs. Pure reactive state.
 */

import { create } from 'zustand';
import { normalizeVirtualPath } from '@/features/editor/domain/document/document-naming';
import {
  deriveServerPermissionGrant,
  resolveEffectiveSessionMode,
  type EffectiveSessionMode,
  type UserModeIntent,
} from '@/features/editor/domain/permissions/editing-capability.policy';
import type { AssetInfo, Page, PageFile } from '@/features/editor/domain/types/core.types';
import { useSettingsStore } from './settings.store';

interface EditorGithubLinkInfo {
  id: string;
  repoFullName: string;
  branch: string;
  lastSyncedAt: string | null;
}

export interface PageBuildConfig {
  compiler?: 'pdflatex' | 'xelatex' | 'lualatex' | 'latex';
  texlive?: string;
  spellLang?: string;
}

export interface DocumentEditorState {
  // ── Coordinate Model (spaceId -> pageId -> activeDocId) ──
  spaceId: string;
  spaceType: 'personal' | 'project';
  projectId: string;
  projectName: string | null;
  workspaceTitle: string;
  rootPageId: string | null;
  rootDocId: string | null;
  mainFilePath: string | null;
  activeDocId: string | null;

  // Backward-compatible aliases
  parentPageId: string | null;
  activePageId: string | null;

  currentPage: Page | PageFile | null;
  activeFilePage: Page | PageFile | null;
  selectedAsset: AssetInfo | null;
  permissions: { role: string; canEdit: boolean; canCompile: boolean } | null;
  githubLink: EditorGithubLinkInfo | null;
  pageBuildConfig: PageBuildConfig | null;

  // ── Setters & Actions ───────────────────────────────────────────────────
  setCurrentPage: (page: Page | PageFile | null | ((prev: Page | PageFile | null) => Page | PageFile | null)) => void;
  setSpaceId: (id: string) => void;
  setProjectId: (id: string) => void;
  setWorkspaceTitle: (workspaceTitle: string) => void;
  setGithubLink: (githubLink: EditorGithubLinkInfo | null) => void;
  setPageBuildConfig: (config: PageBuildConfig | null) => void;
  setRootPageId: (id: string | null) => void;
  setRootDocId: (id: string | null) => void;
  setMainFilePath: (path: string | null) => void;
  setMainDocument: (doc: { rootDocId?: string | null; mainFilePath: string | null }) => void;
  setActiveDocId: (id: string | null) => void;
  setHierarchy: (hierarchy: {
    spaceId?: string;
    projectId?: string;
    rootPageId?: string | null;
    pageId?: string | null;
    activeDocId?: string | null;
  }) => void;
  setActiveFilePage: (page: Page | PageFile | null) => void;
  setSelectedAsset: (asset: AssetInfo | null) => void;
  setWorkspaceContext: (ctx: {
    spaceId: string;
    spaceType?: 'personal' | 'project';
    projectId?: string | null;
    projectName?: string | null;
    workspaceTitle?: string;
    permissions?: { role: string; canEdit: boolean; canCompile: boolean } | null;
    githubLink?: EditorGithubLinkInfo | null;
  }) => void;
  resetPageState: () => void;

  // ── Canonical Manuscript & LaTeX Accessors (Overleaf Parity) ────────────
  getActiveDocument: () => Page | PageFile | null;
  getActiveDocumentId: () => string | null;
  getActiveDocumentTitle: () => string;
  setActiveDocument: (doc: Page | PageFile | null) => void;
  getSpaceId: () => string;
  getProjectId: () => string;
  getRootPageId: () => string | null;
  getActiveDocId: () => string | null;
}

export const usePageStore = create<DocumentEditorState>((set, get) => ({
  currentPage: null,
  spaceId: '',
  spaceType: 'personal',
  projectId: '',
  projectName: null,
  workspaceTitle: '',
  rootPageId: null,
  rootDocId: null,
  mainFilePath: null,
  parentPageId: null,
  activeDocId: null,
  activePageId: null,
  activeFilePage: null,
  selectedAsset: null,
  permissions: null,
  githubLink: null,
  pageBuildConfig: null,

  setCurrentPage: (pageOrUpdater) =>
    set((state) => {
      const next =
        typeof pageOrUpdater === 'function'
          ? pageOrUpdater(state.currentPage)
          : pageOrUpdater;
      const hasDistinctActiveFile =
        state.activeFilePage &&
        next &&
        state.activeFilePage.id !== state.currentPage?.id &&
        state.activeFilePage.id !== next.id;
      const nextParentPageId = state.parentPageId || state.rootPageId || next?.id || null;
      const nextActiveFilePage = hasDistinctActiveFile ? state.activeFilePage : next;
      const nextActivePageId = hasDistinctActiveFile ? state.activeFilePage?.id || null : next?.id || null;
      if (
        state.currentPage === next &&
        state.parentPageId === nextParentPageId &&
        state.rootPageId === nextParentPageId &&
        state.activeFilePage === nextActiveFilePage &&
        state.activePageId === nextActivePageId &&
        state.activeDocId === nextActivePageId
      ) {
        return state;
      }
      return {
        currentPage: next,
        rootPageId: nextParentPageId,
        parentPageId: nextParentPageId,
        activeFilePage: nextActiveFilePage,
        activeDocId: nextActivePageId,
        activePageId: nextActivePageId,
      };
    }),
  setSpaceId: (spaceId) =>
    set((state) => (state.spaceId === spaceId ? state : { spaceId })),
  setProjectId: (projectId) =>
    set((state) => {
      const nextSpaceId = state.spaceId || projectId;
      const nextSpaceType = projectId ? 'project' : state.spaceType;
      if (
        state.projectId === projectId &&
        state.spaceId === nextSpaceId &&
        state.spaceType === nextSpaceType
      ) {
        return state;
      }
      return {
        projectId,
        spaceId: nextSpaceId,
        spaceType: nextSpaceType,
      };
    }),
  setWorkspaceTitle: (workspaceTitle) =>
    set((state) => (state.workspaceTitle === workspaceTitle ? state : { workspaceTitle })),
  setGithubLink: (githubLink) =>
    set((state) => (state.githubLink === githubLink ? state : { githubLink })),
  setPageBuildConfig: (pageBuildConfig) =>
    set((state) => ({
      pageBuildConfig: pageBuildConfig
        ? { ...(state.pageBuildConfig ?? {}), ...pageBuildConfig }
        : null,
    })),
  setRootPageId: (rootPageId) =>
    set((state) =>
      state.rootPageId === rootPageId && state.parentPageId === rootPageId
        ? state
        : { rootPageId, parentPageId: rootPageId },
    ),
  setRootDocId: (rootDocId) =>
    set((state) => (state.rootDocId === rootDocId ? state : { rootDocId })),
  setMainFilePath: (path) =>
    set((state) => {
      const normalized = path ? normalizeVirtualPath(path) || null : null;
      return state.mainFilePath === normalized ? state : { mainFilePath: normalized };
    }),
  setMainDocument: (doc) =>
    set((state) => {
      const normalized = doc.mainFilePath ? normalizeVirtualPath(doc.mainFilePath) || null : null;
      const nextRootDocId = doc.rootDocId !== undefined ? doc.rootDocId : state.rootDocId;
      if (state.mainFilePath === normalized && state.rootDocId === nextRootDocId) {
        return state;
      }
      return {
        mainFilePath: normalized,
        rootDocId: nextRootDocId,
      };
    }),
  setActiveDocId: (activeDocId) =>
    set((state) =>
      state.activeDocId === activeDocId && state.activePageId === activeDocId
        ? state
        : { activeDocId, activePageId: activeDocId },
    ),
  setHierarchy: ({ spaceId, projectId, rootPageId, pageId, activeDocId }) =>
    set((state) => {
      const resolvedSpaceId = spaceId !== undefined ? spaceId : state.spaceId;
      const resolvedProjectId = projectId !== undefined ? projectId : state.projectId;
      const resolvedRoot =
        rootPageId !== undefined ? rootPageId : pageId !== undefined ? pageId : state.rootPageId;
      const resolvedActive = activeDocId !== undefined ? activeDocId : state.activeDocId;
      return {
        spaceId: resolvedSpaceId,
        projectId: resolvedProjectId,
        rootPageId: resolvedRoot,
        parentPageId: resolvedRoot,
        activeDocId: resolvedActive,
        activePageId: resolvedActive,
      };
    }),
  setActiveFilePage: (activeFilePage) =>
    set((state) => {
      const nextActivePageId = (activeFilePage ?? state.currentPage)?.id || null;
      if (
        state.activeFilePage === activeFilePage &&
        state.activePageId === nextActivePageId &&
        state.activeDocId === nextActivePageId
      ) {
        return state;
      }
      return {
        activeFilePage,
        activeDocId: nextActivePageId,
        activePageId: nextActivePageId,
      };
    }),
  setSelectedAsset: (selectedAsset) =>
    set((state) => (state.selectedAsset === selectedAsset ? state : { selectedAsset })),
  setWorkspaceContext: ({
    spaceId,
    spaceType,
    projectId,
    projectName,
    workspaceTitle,
    permissions,
    githubLink,
  }) =>
    set((state) => {
      const resolvedProjectId =
        projectId !== undefined ? (projectId ?? '') : state.projectId;
      return {
        spaceId,
        spaceType:
          spaceType ?? (resolvedProjectId ? 'project' : 'personal'),
        projectId: resolvedProjectId,
        projectName: projectName !== undefined ? (projectName ?? null) : state.projectName,
        workspaceTitle: workspaceTitle !== undefined ? workspaceTitle : state.workspaceTitle,
        permissions: permissions !== undefined ? permissions : state.permissions,
        githubLink: githubLink !== undefined ? githubLink : state.githubLink,
      };
    }),
  resetPageState: () =>
    set({
      currentPage: null,
      spaceId: '',
      spaceType: 'personal',
      projectId: '',
      projectName: null,
      workspaceTitle: '',
      rootPageId: null,
      rootDocId: null,
      mainFilePath: null,
      parentPageId: null,
      activeDocId: null,
      activePageId: null,
      activeFilePage: null,
      selectedAsset: null,
      permissions: null,
      githubLink: null,
      pageBuildConfig: null,
    }),

  // ── Canonical Manuscript Accessor Implementations ───────────────────────
  getActiveDocument: () => get().activeFilePage || get().currentPage,
  getActiveDocumentId: () => get().activeDocId || get().activePageId || (get().activeFilePage || get().currentPage)?.id || null,
  getActiveDocumentTitle: () => (get().activeFilePage || get().currentPage)?.title || 'main.tex',
  setActiveDocument: (doc) =>
    set((state) => {
      const nextDocId = (doc ?? state.currentPage)?.id || null;
      return {
        activeFilePage: doc,
        activeDocId: nextDocId,
        activePageId: nextDocId,
        currentPage: state.currentPage ?? doc,
      };
    }),
  getSpaceId: () => get().spaceId || get().projectId,
  getProjectId: () => get().projectId || (get().spaceType === 'personal' ? '' : get().spaceId),
  getRootPageId: () => get().rootPageId || get().parentPageId,
  getActiveDocId: () => get().activeDocId || get().activePageId,
}));

usePageStore.subscribe((state, prevState) => {
  if (state.permissions !== prevState.permissions) {
    useSettingsStore.getState().syncServerPermissions(state.permissions);
  }
});

export function resolveCurrentSessionCapability(): EffectiveSessionMode {
  const permissions = usePageStore.getState().permissions;
  const settings = useSettingsStore.getState();
  const grant = deriveServerPermissionGrant(permissions);
  const intent: UserModeIntent =
    settings.userModeIntent === 'viewing' ||
    (settings.isLocked && grant !== 'viewer' && grant !== 'revoked')
      ? 'viewing'
      : settings.userModeIntent;
  return resolveEffectiveSessionMode({
    grant,
    userModeIntent: intent,
    permissions,
  });
}

export function useEffectiveSessionMode(): EffectiveSessionMode {
  const permissions = usePageStore((s) => s.permissions);
  const userModeIntent = useSettingsStore((s) => s.userModeIntent);
  const isLocked = useSettingsStore((s) => s.isLocked);
  const grant = deriveServerPermissionGrant(permissions);
  const intent: UserModeIntent =
    userModeIntent === 'viewing' || (isLocked && grant !== 'viewer' && grant !== 'revoked')
      ? 'viewing'
      : userModeIntent;
  return resolveEffectiveSessionMode({
    grant,
    userModeIntent: intent,
    permissions,
  });
}

export type { AssetInfo };
