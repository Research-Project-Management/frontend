import type React from 'react';
import {
  Activity,
  BarChart3,
  Compass,
  Flag,
  FlaskConical,
  FolderPlus,
  Globe,
  Home,
  LogOut,
  Mail,
  MessageSquare,
  Settings,
  SunMoon,
  UserStar,
} from 'lucide-react';
import {
  AIIcon,
  AddWorkItemIcon,
  DraftsIcon,
  LibraryIcon,
  PagesIcon,
  ProjectsIcon,
  StickiesIcon,
  WorkItemsIcon,
} from '@/shared/components/icons';
import { APP_EVENTS, type AppEventName } from '@/config/events';
import { buildExperimentsHref } from '@/shared/lib/experiments-routes';
import type { SearchSpace } from './search.types';

export type PaletteSubView = 'root' | 'projects' | 'milestones' | 'theme' | 'timezone';

export type PaletteGroupId = 'Create' | 'Navigate' | 'Preferences' | 'Account';

export type ChordShortcut = readonly [string, string];

export interface PaletteCommandItem {
  readonly id: string;
  readonly group: PaletteGroupId;
  readonly label: string;
  readonly keywords?: readonly string[];
  readonly icon: React.ComponentType<{ className?: string }>;
  readonly shortcut?: ChordShortcut;
  readonly hasSubView?: boolean;
  readonly perform: () => void;
}

export interface TimezoneOption {
  readonly value: string;
  readonly label: string;
}

export const COMMON_TIMEZONE_OPTIONS: readonly TimezoneOption[] = [
  { value: 'Asia/Ho_Chi_Minh', label: 'Ho Chi Minh (UTC+7)' },
  { value: 'Asia/Bangkok', label: 'Bangkok (UTC+7)' },
  { value: 'Asia/Singapore', label: 'Singapore (UTC+8)' },
  { value: 'Asia/Tokyo', label: 'Tokyo (UTC+9)' },
  { value: 'Asia/Seoul', label: 'Seoul (UTC+9)' },
  { value: 'Australia/Sydney', label: 'Sydney (UTC+10)' },
  { value: 'UTC', label: 'UTC (UTC+0)' },
  { value: 'Europe/London', label: 'London (UTC+0)' },
  { value: 'Europe/Berlin', label: 'Berlin (UTC+1)' },
  { value: 'America/New_York', label: 'New York (UTC-5)' },
  { value: 'America/Chicago', label: 'Chicago (UTC-6)' },
  { value: 'America/Los_Angeles', label: 'Los Angeles (UTC-8)' },
] as const;

export const PALETTE_GROUP_ORDER: readonly PaletteGroupId[] = [
  'Create',
  'Navigate',
  'Preferences',
  'Account',
];

export interface BuildPaletteCommandsContext {
  readonly space: SearchSpace;
  readonly pathname: string;
  readonly pushRoute: (href: string) => void;
  readonly emitEvent: (event: AppEventName) => void;
  readonly openSubView: (view: Exclude<PaletteSubView, 'root'>) => void;
  readonly logout: () => void;
}

function resolveSettingsHref(pathname: string): string {
  const existingReturnUrl =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('returnUrl')
      : null;
  const returnUrl = pathname && !pathname.startsWith('/settings') ? pathname : existingReturnUrl;
  return returnUrl ? `/settings?returnUrl=${encodeURIComponent(returnUrl)}` : '/settings';
}

export function buildPaletteCommands(ctx: BuildPaletteCommandsContext): PaletteCommandItem[] {
  const { space, pathname, pushRoute, emitEvent, openSubView, logout } = ctx;
  const isProject = space.kind === 'project';
  const projectId = space.spaceId;

  const pagesBasePath = isProject ? `/projects/${projectId}/pages` : '/pages';
  const experimentsBasePath = buildExperimentsHref({ spaceId: projectId });
  const workItemsBasePath = isProject ? `/projects/${projectId}/work-items` : '/work-items';
  const messagesPath = isProject ? `/projects/${projectId}/chat` : '/chat';
  const homePath = isProject ? `/projects/${projectId}/overview` : '/home';

  const createCommands: PaletteCommandItem[] = [
    {
      id: 'create-page',
      group: 'Create',
      label: 'New page',
      keywords: ['doc', 'latex', 'document', 'manuscript'],
      icon: PagesIcon,
      shortcut: ['N', 'D'],
      perform: () => {
        if (pathname === pagesBasePath || pathname.startsWith(`${pagesBasePath}/`)) {
          emitEvent(APP_EVENTS.OPEN_NEW_PAGE_MODAL);
        } else {
          pushRoute(`${pagesBasePath}?create=1`);
        }
      },
    },
    {
      id: 'create-paper',
      group: 'Create',
      label: 'New paper',
      keywords: ['library', 'reference', 'doi', 'bibtex', 'pdf', 'import'],
      icon: LibraryIcon,
      shortcut: ['N', 'L'],
      perform: () => {
        if (pathname === '/library' || pathname.startsWith('/library/')) {
          emitEvent(APP_EVENTS.OPEN_NEW_LIBRARY_PAPER);
        } else {
          pushRoute('/library?create=1');
        }
      },
    },
    {
      id: 'create-experiment',
      group: 'Create',
      label: 'New experiment',
      keywords: ['labs', 'run', 'group', 'benchmark'],
      icon: FlaskConical,
      shortcut: ['N', 'E'],
      perform: () => {
        if (pathname === experimentsBasePath || pathname.startsWith(`${experimentsBasePath}/`)) {
          emitEvent(APP_EVENTS.OPEN_NEW_EXPERIMENT_MODAL);
        } else {
          pushRoute(`${experimentsBasePath}?create=1`);
        }
      },
    },
    {
      id: 'create-work-item',
      group: 'Create',
      label: 'New work item',
      keywords: ['task', 'issue', 'todo'],
      icon: AddWorkItemIcon,
      shortcut: ['N', 'I'],
      perform: () => {
        if (pathname === workItemsBasePath || pathname.startsWith(`${workItemsBasePath}/`)) {
          emitEvent(APP_EVENTS.OPEN_NEW_WORK_ITEM_MODAL);
        } else {
          pushRoute(isProject ? `${workItemsBasePath}?action=new` : '/work-items?create=1');
        }
      },
    },
    {
      id: 'create-project',
      group: 'Create',
      label: 'New project',
      keywords: ['space', 'research', 'create'],
      icon: FolderPlus,
      shortcut: ['N', 'P'],
      perform: () => emitEvent(APP_EVENTS.OPEN_CREATE_PROJECT),
    },
  ];

  const navigateBase: PaletteCommandItem[] = [
    {
      id: 'open-project',
      group: 'Navigate',
      label: 'Open a project',
      keywords: ['switch', 'space', 'personal'],
      icon: ProjectsIcon,
      shortcut: ['O', 'P'],
      hasSubView: true,
      perform: () => openSubView('projects'),
    },
    {
      id: 'open-milestone',
      group: 'Navigate',
      label: 'Open a milestone',
      keywords: ['deadline', 'sprint', 'phase'],
      icon: Flag,
      shortcut: ['O', 'M'],
      hasSubView: true,
      perform: () => openSubView('milestones'),
    },
    {
      id: 'go-home',
      group: 'Navigate',
      label: 'Go to home',
      keywords: ['overview', 'dashboard'],
      icon: isProject ? Compass : Home,
      shortcut: ['G', 'H'],
      perform: () => pushRoute(homePath),
    },
    {
      id: 'go-your-work',
      group: 'Navigate',
      label: 'Go to your work',
      keywords: ['assigned', 'created'],
      icon: UserStar,
      shortcut: ['G', 'Y'],
      perform: () => pushRoute('/your-work'),
    },
    {
      id: 'go-library',
      group: 'Navigate',
      label: 'Go to library',
      keywords: ['papers', 'references', 'citations', 'pdf'],
      icon: LibraryIcon,
      shortcut: ['G', 'L'],
      perform: () => pushRoute('/library'),
    },
    {
      id: 'go-experiments',
      group: 'Navigate',
      label: 'Go to experiments',
      keywords: ['labs', 'runs', 'sweeps', 'artifacts'],
      icon: FlaskConical,
      shortcut: ['G', 'E'],
      perform: () => pushRoute(experimentsBasePath),
    },
    {
      id: 'go-pages',
      group: 'Navigate',
      label: 'Go to pages',
      keywords: ['latex', 'docs', 'documents'],
      icon: PagesIcon,
      shortcut: ['G', 'D'],
      perform: () => pushRoute(pagesBasePath),
    },
    {
      id: 'go-ai',
      group: 'Navigate',
      label: 'Go to AI',
      keywords: ['assistant', 'chat', 'researcher'],
      icon: AIIcon,
      shortcut: ['G', 'A'],
      perform: () => pushRoute('/ai'),
    },
    {
      id: 'go-work-items',
      group: 'Navigate',
      label: 'Go to work items',
      keywords: ['tasks', 'kanban', 'board', 'list'],
      icon: WorkItemsIcon,
      shortcut: ['G', 'W'],
      perform: () => pushRoute(workItemsBasePath),
    },
    {
      id: 'go-messages',
      group: 'Navigate',
      label: 'Go to messages',
      keywords: ['chat', 'channels', 'dm'],
      icon: MessageSquare,
      shortcut: ['G', 'M'],
      perform: () => pushRoute(messagesPath),
    },
  ];

  const navigateSpaceSpecific: PaletteCommandItem[] = isProject
    ? [
        {
          id: 'go-analytics',
          group: 'Navigate',
          label: 'Go to analytics',
          keywords: ['metrics', 'charts'],
          icon: BarChart3,
          perform: () => pushRoute(`/projects/${projectId}/analytics`),
        },
        {
          id: 'go-activity',
          group: 'Navigate',
          label: 'Go to activity',
          keywords: ['feed', 'log', 'history'],
          icon: Activity,
          perform: () => pushRoute(`/projects/${projectId}/activity`),
        },
        {
          id: 'go-project-settings',
          group: 'Navigate',
          label: 'Go to project settings',
          keywords: ['members', 'states', 'labels', 'modules'],
          icon: Settings,
          perform: () => pushRoute(`/projects/${projectId}/settings`),
        },
      ]
    : [
        {
          id: 'go-drafts',
          group: 'Navigate',
          label: 'Go to drafts',
          keywords: ['staging', 'notes'],
          icon: DraftsIcon,
          perform: () => pushRoute('/drafts'),
        },
        {
          id: 'go-stickies',
          group: 'Navigate',
          label: 'Go to stickies',
          keywords: ['notes', 'scratchpad'],
          icon: StickiesIcon,
          perform: () => pushRoute('/stickies'),
        },
      ];

  const preferencesCommands: PaletteCommandItem[] = [
    {
      id: 'change-theme',
      group: 'Preferences',
      label: 'Change theme',
      keywords: ['appearance', 'dark', 'light', 'system'],
      icon: SunMoon,
      hasSubView: true,
      perform: () => openSubView('theme'),
    },
    {
      id: 'change-timezone',
      group: 'Preferences',
      label: 'Change timezone',
      keywords: ['time', 'region', 'utc'],
      icon: Globe,
      hasSubView: true,
      perform: () => openSubView('timezone'),
    },
  ];

  const accountCommands: PaletteCommandItem[] = [
    {
      id: 'project-invites',
      group: 'Account',
      label: 'Project invites',
      keywords: ['invitations', 'join'],
      icon: Mail,
      perform: () => emitEvent(APP_EVENTS.OPEN_PROJECT_INVITES),
    },
    {
      id: 'account-settings',
      group: 'Account',
      label: 'Account settings',
      keywords: ['profile', 'preferences', 'security', 'api'],
      icon: Settings,
      perform: () => pushRoute(resolveSettingsHref(pathname)),
    },
    {
      id: 'sign-out',
      group: 'Account',
      label: 'Sign out',
      keywords: ['logout', 'exit'],
      icon: LogOut,
      perform: logout,
    },
  ];

  return [
    ...createCommands,
    ...navigateBase,
    ...navigateSpaceSpecific,
    ...preferencesCommands,
    ...accountCommands,
  ];
}

export function groupPaletteCommands(
  commands: readonly PaletteCommandItem[],
): Array<{ group: PaletteGroupId; items: PaletteCommandItem[] }> {
  const byGroup = new Map<PaletteGroupId, PaletteCommandItem[]>();
  for (const cmd of commands) {
    const bucket = byGroup.get(cmd.group);
    if (bucket) {
      bucket.push(cmd);
    } else {
      byGroup.set(cmd.group, [cmd]);
    }
  }

  const ordered: Array<{ group: PaletteGroupId; items: PaletteCommandItem[] }> = [];
  for (const group of PALETTE_GROUP_ORDER) {
    const items = byGroup.get(group);
    if (items && items.length > 0) {
      ordered.push({ group, items });
    }
  }
  return ordered;
}

export function filterPaletteCommands(
  commands: readonly PaletteCommandItem[],
  queryLower: string,
): PaletteCommandItem[] {
  if (!queryLower) return [];
  const matched: PaletteCommandItem[] = [];
  for (const cmd of commands) {
    if (cmd.label.toLowerCase().includes(queryLower)) {
      matched.push(cmd);
      continue;
    }
    if (cmd.keywords?.some((kw) => kw.includes(queryLower))) {
      matched.push(cmd);
    }
  }
  return matched;
}
