import { isExperimentsPathname } from './experiments';

export type ActiveBusinessModule = 'projects' | 'library' | 'experiments' | 'writing';

/** Resolve the webapp surface that owns the current AI turn. */
export function readActiveBusinessModule(
  pathname?: string | null,
): ActiveBusinessModule | undefined {
  if (!pathname) return undefined;
  if (isExperimentsPathname(pathname)) return 'experiments';
  if (pathname === '/library' || pathname.startsWith('/library/')) return 'library';
  if (
    pathname === '/writing' ||
    pathname.startsWith('/writing/') ||
    /\/writing(?:\/|$)/.test(pathname) ||
    pathname === '/pages' ||
    pathname.startsWith('/pages/') ||
    /\/pages\/[^/]+(?:\/|$)/.test(pathname) ||
    pathname === '/drafts' ||
    pathname.startsWith('/drafts/') ||
    /\/editor(?:\/|$)/.test(pathname)
  ) {
    return 'writing';
  }
  if (
    pathname === '/work-items' ||
    pathname.startsWith('/work-items/') ||
    pathname === '/milestones' ||
    pathname.startsWith('/milestones/') ||
    pathname === '/your-work' ||
    pathname.startsWith('/your-work/') ||
    pathname === '/stickies' ||
    pathname.startsWith('/stickies/') ||
    pathname === '/chat' ||
    pathname.startsWith('/chat/') ||
    /^\/spaces\/[^/]+(?:\/overview)?$/.test(pathname) ||
    /\/spaces\/[^/]+\/(?:work-items|milestones|your-work|activity|chat)(?:\/|$)/.test(pathname)
  ) {
    return 'projects';
  }
  return undefined;
}
