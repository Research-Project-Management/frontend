'use client';

/**
 * useEditorScope.ts
 *
 * Canonical React hook resolving (spaceId, rootPageId, activeFileId, effectiveScopeId)
 * from Next.js route params + URL search params + usePageStore.
 */

import { useMemo } from 'react';
import { useParams, usePathname, useSearchParams } from 'next/navigation';
import { useShallow } from 'zustand/react/shallow';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { usePageStore } from '../store/editor.store';
import {
  resolveEditorScopeFromState,
  type EditorScopeOverrides,
  type ResolvedEditorScope,
} from '../coordinator/editor-scope';
import { isPersonalSpaceRoute } from '@/features/shell/lib/space-routing';

export type { ResolvedEditorScope, EditorScopeOverrides };

export function useEditorScope(overrides?: EditorScopeOverrides): ResolvedEditorScope {
  const params = useParams<{ projectId?: string; pageId?: string }>();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const fileParam = searchParams.get('file');
  const isPersonalRoute = isPersonalSpaceRoute(pathname) || !params?.projectId;
  const { user } = useAuth();

  const storeSlice = usePageStore(
    useShallow((s) => ({
      spaceType: s.spaceType,
      spaceId: s.spaceId,
      projectId: s.projectId,
      rootPageId: s.rootPageId,
      activeDocId: s.activeDocId,
      currentPage: s.currentPage,
      activeFilePage: s.activeFilePage,
    })),
  );

  return useMemo(
    () =>
      resolveEditorScopeFromState(storeSlice, {
        spaceKind: isPersonalRoute ? 'personal' : overrides?.spaceKind,
        spaceId: isPersonalRoute ? user?.id : overrides?.spaceId,
        projectId: isPersonalRoute ? undefined : overrides?.projectId ?? params?.projectId,
        pageId: overrides?.pageId ?? params?.pageId,
        fileId: overrides?.fileId ?? fileParam,
      }),
    [
      storeSlice,
      isPersonalRoute,
      user?.id,
      overrides?.spaceKind,
      overrides?.spaceId,
      overrides?.projectId,
      overrides?.pageId,
      overrides?.fileId,
      params?.projectId,
      params?.pageId,
      fileParam,
    ],
  );
}
