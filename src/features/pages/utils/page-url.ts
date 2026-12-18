import {
  buildPageScopeHref,
  type BuildPageEditorHrefOptions,
} from '@/features/editor/core/coordinator/editor-scope';
import { copyToClipboard } from '@/shared/lib/utils';
import { toast } from 'sonner';
import type { Page } from '../types/page.types';

function extractEntityId(value?: string | { id?: string } | Record<string, unknown> | null): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value || null;
  if (typeof value === 'object' && 'id' in value && typeof value.id === 'string') {
    return value.id || null;
  }
  return null;
}

export async function copyPageLink(relativeHref: string): Promise<void> {
  if (typeof window === 'undefined') return;
  const fullUrl = `${window.location.origin}${relativeHref}`;
  const ok = await copyToClipboard(fullUrl);
  if (ok) toast.success('Copied link', { id: 'copy-page-link' });
  else toast.error('Copy failed', { id: 'copy-page-link' });
}

export function buildPageEditorHref(
  pageId: string,
  options?: BuildPageEditorHrefOptions,
): string;
export function buildPageEditorHref(
  page: Pick<Page, 'id' | 'spaceId' | 'isPersonal' | 'mainFile' | 'mainFileId'>,
  routeProjectId?: string | null,
): string;
export function buildPageEditorHref(
  pageOrId: string | Pick<Page, 'id' | 'spaceId' | 'isPersonal' | 'mainFile' | 'mainFileId'>,
  optionsOrRouteProjectId?: BuildPageEditorHrefOptions | string | null,
): string {
  if (typeof pageOrId === 'string') {
    const opts =
      typeof optionsOrRouteProjectId === 'object' && optionsOrRouteProjectId !== null
        ? optionsOrRouteProjectId
        : { spaceId: optionsOrRouteProjectId };
    return buildPageScopeHref(pageOrId, opts);
  }

  const mainFileId = pageOrId.mainFileId || extractEntityId(pageOrId.mainFile);
  const pageSpaceId = extractEntityId(pageOrId.spaceId);
  const hasExplicitRoute = optionsOrRouteProjectId !== undefined;
  const routeProjectId =
    typeof optionsOrRouteProjectId === 'string' ? optionsOrRouteProjectId.trim() : '';
  const cleanRouteProjectId =
    routeProjectId && routeProjectId !== 'personal' ? routeProjectId : null;

  let isPersonal: boolean;
  let resolvedProjectId: string | null;

  if (pageOrId.isPersonal === true) {
    isPersonal = true;
    resolvedProjectId = null;
  } else if (hasExplicitRoute) {
    isPersonal = !cleanRouteProjectId;
    resolvedProjectId = cleanRouteProjectId;
  } else {
    resolvedProjectId = pageSpaceId && pageSpaceId !== 'personal' ? pageSpaceId : null;
    isPersonal = !resolvedProjectId || pageSpaceId === 'personal';
  }

  return buildPageScopeHref(pageOrId.id, {
    spaceKind: isPersonal ? 'personal' : 'project',
    spaceId: isPersonal ? null : resolvedProjectId,
    fileId: mainFileId,
  });
}
