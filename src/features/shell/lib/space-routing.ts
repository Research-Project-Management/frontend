import { buildExperimentsHref } from '@/shared/lib/experiments-routes';

/**
 * Pure routing helpers for switching between Personal and Project spaces.
 */

const PERSONAL_ROUTE_PREFIXES = [
  '/home',
  '/your-work',
  '/drafts',
  '/stickies',
  '/writing',
  '/experiments',
  '/settings',
  '/milestones',
  '/work-items',
  '/chat',
] as const;

const LIBRARY_SPACE_QUERY_KEYS = [
  'collectionId',
  'selectedItemId',
  'savedSearchId',
  'feedId',
] as const;

function hasLibrarySpaceQuery(search?: string | null): boolean {
  if (!search) return false;
  const params = new URLSearchParams(search);
  return LIBRARY_SPACE_QUERY_KEYS.some((key) => params.has(key));
}

export function isPersonalSpaceRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return PERSONAL_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function resolvePersonalSwitchPath(
  pathname: string | null | undefined,
  search?: string | null,
): string | null {
  if (!pathname) return null;
  if (pathname.startsWith('/library/')) return '/library';
  if (pathname === '/library' && hasLibrarySpaceQuery(search)) return '/library';
  if (!pathname.startsWith('/projects/')) return null;

  if (/^\/projects\/[^/]+\/work-items(\/|$)/.test(pathname)) return '/work-items';
  if (/^\/projects\/[^/]+\/milestones(\/|$)/.test(pathname)) return '/milestones';
  if (pathname.includes('/settings')) return '/settings';
  if (pathname.includes('/writing')) return '/writing';
  if (pathname.includes('/experiments')) return buildExperimentsHref();
  if (pathname.includes('/analytics')) return '/your-work';
  if (pathname.includes('/activity')) return '/your-work/activity';
  if (pathname.includes('/chat')) return '/chat';
  return '/home';
}

export function resolveProjectSwitchPath(
  pathname: string | null | undefined,
  targetProjectId: string,
  currentProjectId?: string,
  search?: string | null,
): string | null {
  if (!pathname) return `/projects/${targetProjectId}/overview`;
  if (pathname.startsWith('/library/')) return '/library';
  if (pathname === '/library') {
    return hasLibrarySpaceQuery(search) ? '/library' : null;
  }
  if (pathname.startsWith('/ai')) return null;

  if (pathname === '/work-items' || pathname.startsWith('/work-items/')) {
    return `/projects/${targetProjectId}/work-items`;
  }
  if (pathname === '/milestones' || pathname.startsWith('/milestones/')) {
    return `/projects/${targetProjectId}/milestones`;
  }
  if (pathname === '/chat' || pathname.startsWith('/chat/')) {
    return `/projects/${targetProjectId}/chat`;
  }
  if (pathname === '/your-work/activity' || pathname.startsWith('/your-work/activity/')) {
    return `/projects/${targetProjectId}/activity`;
  }
  if (pathname === '/your-work' || pathname.startsWith('/your-work/')) {
    return `/projects/${targetProjectId}/analytics`;
  }
  if (pathname.startsWith('/settings') || pathname.includes('/settings')) {
    return `/projects/${targetProjectId}/settings`;
  }
  if (pathname.startsWith('/writing') || pathname.includes('/writing')) {
    return `/projects/${targetProjectId}/writing`;
  }
  if (pathname.startsWith('/experiments') || pathname.includes('/experiments')) {
    return buildExperimentsHref({ spaceId: targetProjectId });
  }
  if (pathname.startsWith('/projects/') && currentProjectId) {
    return pathname.replace(`/projects/${currentProjectId}`, `/projects/${targetProjectId}`);
  }
  return `/projects/${targetProjectId}/overview`;
}

export function getProjectMemberCount(project: {
  members?: readonly unknown[] | null;
  memberCount?: number | null;
  _count?: { members?: number | null } | null;
}): number {
  if (Array.isArray(project.members) && project.members.length > 0) {
    return project.members.length;
  }
  if (typeof project.memberCount === 'number' && project.memberCount > 0) {
    return project.memberCount;
  }
  if (typeof project._count?.members === 'number' && project._count.members > 0) {
    return project._count.members;
  }
  return 1;
}
