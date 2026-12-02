'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  BookOpen,
  Bot,
  CheckSquare,
  Compass,
  FileText,
  Flag,
  FolderKanban,
  HardDrive,
  Home,
  MessageSquare,
  FlaskConical,
  Monitor,
  Moon,
  Settings,
  StickyNote,
  Sun,
  User,
} from 'lucide-react';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@/shared/components/ui/command';
import { cn } from '@/shared/lib/utils';
import { useTheme, type Theme } from '@/shared/providers/theme-provider';
import { APP_EVENTS, onAppEvent } from '@/config/events';
import { useWorkspaceContextStore } from '../store/workspace-context.store';
import { useProjects } from '@/features/projects/shell/hooks/use-project';
import { pageKeys } from '@/features/pages/hooks/use-page';
import { PageService } from '@/features/pages/services/page.service';
import { buildPageEditorHref } from '@/features/pages/utils/page-url';
import { libraryKeys } from '@/features/library/sdk/query-keys';
import { ItemsService } from '@/features/library/sdk/clients/items.client';
import { itemKeys } from '@/features/projects/project-id/work-items/hooks/use-query';
import { workItemApi } from '@/features/projects/project-id/work-items/services/item.service';

interface NavAction {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  keywords: string[];
  accent?: 'ai';
}

const THEME_ITEMS: ReadonlyArray<{ label: string; value: Theme; icon: typeof Sun }> = [
  { label: 'Light theme', value: 'light', icon: Sun },
  { label: 'Dark theme', value: 'dark', icon: Moon },
  { label: 'System theme', value: 'system', icon: Monitor },
];

export function GlobalCommandPalette() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const activeSpace = useWorkspaceContextStore((s) => s.activeSpace);
  const setPersonalSpace = useWorkspaceContextStore((s) => s.setPersonalSpace);
  const setProjectSpace = useWorkspaceContextStore((s) => s.setProjectSpace);

  const isProjectSpace = activeSpace.type === 'project' && Boolean(activeSpace.projectId);
  const activeProjectId = isProjectSpace ? activeSpace.projectId : null;
  const pageSpaceId = activeProjectId ?? 'me';
  const libraryScope = activeProjectId ?? 'user';

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };

    const unsubscribeQuickSearch = onAppEvent(APP_EVENTS.OPEN_QUICK_SEARCH, () => {
      setOpen(true);
    });

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      unsubscribeQuickSearch();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setQuery('');
    }
  };

  const { projects } = useProjects();
  const activeProjects = useMemo(
    () => projects.filter((p) => !p.isArchived),
    [projects],
  );

  const { data: pages = [] } = useQuery({
    queryKey: pageKeys.space(pageSpaceId),
    queryFn: () => PageService.list(pageSpaceId),
    enabled: open && Boolean(pageSpaceId),
    staleTime: 30_000,
  });

  const { data: libraryData } = useQuery({
    queryKey: libraryKeys.items(libraryScope, { limit: 60 }),
    queryFn: ({ signal }) => ItemsService.getAll(libraryScope, { limit: 60 }, { signal }),
    enabled: open,
    staleTime: 30_000,
  });

  const { data: projectWorkItems } = useQuery({
    queryKey: itemKeys.project(activeProjectId ?? ''),
    queryFn: () => workItemApi.items.getProjectItems(activeProjectId ?? ''),
    enabled: open && Boolean(activeProjectId),
    staleTime: 30_000,
  });

  const { data: personalWorkItems = [] } = useQuery({
    queryKey: [...itemKeys.all, 'personal-search'] as const,
    queryFn: () => workItemApi.items.getItems(),
    enabled: open && !activeProjectId,
    staleTime: 30_000,
  });

  const workItems = useMemo(() => {
    const list = activeProjectId
      ? (projectWorkItems?.items ?? [])
      : personalWorkItems;
    return list.slice(0, 40);
  }, [activeProjectId, projectWorkItems?.items, personalWorkItems]);

  const papers = useMemo(
    () => (libraryData?.items ?? []).slice(0, 40),
    [libraryData?.items],
  );

  const visiblePages = useMemo(() => pages.slice(0, 40), [pages]);

  const navigationItems: NavAction[] = useMemo(() => {
    if (activeProjectId) {
      return [
        {
          label: 'Overview',
          href: `/projects/${activeProjectId}/overview`,
          icon: Compass,
          keywords: ['dashboard', 'project', 'summary'],
        },
        {
          label: 'Work items',
          href: `/projects/${activeProjectId}/work-items`,
          icon: CheckSquare,
          keywords: ['tasks', 'kanban', 'board', 'issues', 'timeline'],
        },
        {
          label: 'Milestones',
          href: `/projects/${activeProjectId}/milestones`,
          icon: Flag,
          keywords: ['roadmap', 'deadlines', 'releases'],
        },
        {
          label: 'Pages & Manuscripts',
          href: `/projects/${activeProjectId}/pages`,
          icon: FileText,
          keywords: ['latex', 'documents', 'editor', 'overleaf'],
        },
        {
          label: 'Library',
          href: '/library',
          icon: BookOpen,
          keywords: ['papers', 'citations', 'pdf', 'references'],
        },
        {
          label: 'Labs & Experiments',
          href: `/projects/${activeProjectId}/experiments`,
          icon: FlaskConical,
          keywords: ['runs', 'datasets', 'metrics'],
        },
        {
          label: 'Project Chat',
          href: `/projects/${activeProjectId}/messages`,
          icon: MessageSquare,
          keywords: ['messages', 'channels', 'team'],
        },
        {
          label: 'Storage',
          href: `/projects/${activeProjectId}/storage`,
          icon: HardDrive,
          keywords: ['files', 'assets', 'drive'],
        },
        {
          label: 'AI Assistant',
          href: '/ai',
          icon: Bot,
          keywords: ['copilot', 'research', 'ask'],
          accent: 'ai',
        },
        {
          label: 'Project Settings',
          href: `/projects/${activeProjectId}/settings`,
          icon: Settings,
          keywords: ['members', 'permissions', 'labels', 'states'],
        },
      ];
    }

    return [
      {
        label: 'Home',
        href: '/home',
        icon: Home,
        keywords: ['dashboard', 'recent', 'personal'],
      },
      {
        label: 'Your work',
        href: '/your-work',
        icon: CheckSquare,
        keywords: ['tasks', 'assigned', 'created', 'activity'],
      },
      {
        label: 'Pages & Manuscripts',
        href: '/pages',
        icon: FileText,
        keywords: ['latex', 'documents', 'notes', 'editor'],
      },
      {
        label: 'Library',
        href: '/library',
        icon: BookOpen,
        keywords: ['papers', 'citations', 'pdf', 'references'],
      },
      {
        label: 'Labs & Experiments',
        href: '/experiments',
        icon: FlaskConical,
        keywords: ['runs', 'datasets', 'metrics'],
      },
      {
        label: 'Drafts',
        href: '/drafts',
        icon: FileText,
        keywords: ['notes', 'scratchpad'],
      },
      {
        label: 'Stickies',
        href: '/stickies',
        icon: StickyNote,
        keywords: ['memos', 'quick notes'],
      },
      {
        label: 'Storage',
        href: '/storage',
        icon: HardDrive,
        keywords: ['files', 'cloud', 'drive'],
      },
      {
        label: 'AI Assistant',
        href: '/ai',
        icon: Bot,
        keywords: ['copilot', 'chat', 'research'],
        accent: 'ai',
      },
      {
        label: 'Settings',
        href: '/settings',
        icon: Settings,
        keywords: ['preferences', 'account', 'api key', 'security'],
      },
    ];
  }, [activeProjectId]);

  if (!open) return null;

  const hasQuery = query.trim().length > 0;

  const navigateTo = (href: string) => {
    handleOpenChange(false);
    router.push(href);
  };

  const handleSwitchPersonal = () => {
    handleOpenChange(false);
    setPersonalSpace();
    router.push('/home');
  };

  const handleSwitchProject = (proj: {
    id: string;
    name: string;
    avatar?: string | null;
  }) => {
    handleOpenChange(false);
    setProjectSpace(proj);
    router.push(`/projects/${proj.id}/overview`);
  };

  const applyTheme = (nextTheme: Theme) => {
    setTheme(nextTheme);
    handleOpenChange(false);
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Search Workspace"
      description="Search manuscripts, papers, work items, spaces, and navigation"
    >
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder={
          activeProjectId
            ? `Search in ${activeSpace.projectName || 'project'}...`
            : 'Search manuscripts, papers, work items, or spaces...'
        }
      />
      <CommandList>
        <CommandEmpty>No matching results found.</CommandEmpty>

        {visiblePages.length > 0 && (
          <CommandGroup heading="Pages & Manuscripts">
            {(hasQuery ? visiblePages : visiblePages.slice(0, 5)).map((page) => {
              const title = page.title?.trim() || 'Untitled manuscript';
              const href = buildPageEditorHref(page, activeProjectId);
              return (
                <CommandItem
                  key={`page-${page.id}`}
                  value={`page manuscript ${title} ${page.id}`}
                  onSelect={() => navigateTo(href)}
                >
                  <FileText className="size-4 text-muted-foreground" />
                  <span className="truncate">{title}</span>
                  <CommandShortcut>Page</CommandShortcut>
                </CommandItem>
              );
            })}
          </CommandGroup>
        )}

        {workItems.length > 0 && (
          <CommandGroup heading="Work Items">
            {(hasQuery ? workItems : workItems.slice(0, 5)).map((item) => {
              const title = item.title?.trim() || 'Untitled item';
              const targetPid = item.projectId || activeProjectId;
              const href = targetPid
                ? `/projects/${targetPid}/work-items?workItem=${encodeURIComponent(item.id)}`
                : '/your-work';
              return (
                <CommandItem
                  key={`wi-${item.id}`}
                  value={`work item task ${item.identifier ?? ''} ${title}`}
                  onSelect={() => navigateTo(href)}
                >
                  <CheckSquare className="size-4 text-muted-foreground" />
                  <span className="truncate">{title}</span>
                  {item.identifier && (
                    <CommandShortcut>{item.identifier}</CommandShortcut>
                  )}
                </CommandItem>
              );
            })}
          </CommandGroup>
        )}

        {papers.length > 0 && (
          <CommandGroup heading="Library">
            {(hasQuery ? papers : papers.slice(0, 5)).map((paper) => {
              const title = paper.title?.trim() || 'Untitled paper';
              const authorsText = Array.isArray(paper.authors)
                ? paper.authors.join(' ')
                : '';
              const year = paper.year ? String(paper.year) : '';
              return (
                <CommandItem
                  key={`paper-${paper.id}`}
                  value={`paper citation ${title} ${authorsText} ${year} ${paper.doi ?? ''}`}
                  onSelect={() => navigateTo(`/library/papers/${encodeURIComponent(paper.id)}`)}
                >
                  <BookOpen className="size-4 text-muted-foreground" />
                  <span className="truncate">{title}</span>
                  {year && <CommandShortcut>{year}</CommandShortcut>}
                </CommandItem>
              );
            })}
          </CommandGroup>
        )}

        {(isProjectSpace || activeProjects.length > 0) && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Spaces">
              {isProjectSpace && (
                <CommandItem
                  value="personal space home private workspace"
                  onSelect={handleSwitchPersonal}
                >
                  <User className="size-4 text-muted-foreground" />
                  <span className="truncate">Personal Space</span>
                  <CommandShortcut>Switch space</CommandShortcut>
                </CommandItem>
              )}
              {activeProjects
                .filter((proj) => !isProjectSpace || proj.id !== activeProjectId)
                .map((proj) => (
                  <CommandItem
                    key={`space-${proj.id}`}
                    value={`project space ${proj.name} ${proj.identifier ?? ''}`}
                    onSelect={() =>
                      handleSwitchProject({
                        id: proj.id,
                        name: proj.name,
                        avatar: proj.avatar,
                      })
                    }
                  >
                    <FolderKanban className="size-4 text-muted-foreground" />
                    <span className="truncate">{proj.name}</span>
                    <CommandShortcut>Switch space</CommandShortcut>
                  </CommandItem>
                ))}
            </CommandGroup>
          </>
        )}

        <CommandSeparator />
        <CommandGroup heading="Go to">
          {navigationItems.map((item) => {
            const Icon = item.icon;
            return (
              <CommandItem
                key={item.href}
                value={`goto ${item.label} ${item.keywords.join(' ')}`}
                onSelect={() => navigateTo(item.href)}
              >
                <Icon
                  className={cn(
                    'size-4',
                    item.accent === 'ai' ? 'text-ai' : 'text-muted-foreground',
                  )}
                />
                <span className="truncate">{item.label}</span>
              </CommandItem>
            );
          })}
        </CommandGroup>

        {hasQuery && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Appearance">
              {THEME_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <CommandItem
                    key={item.value}
                    value={`theme appearance ${item.label}`}
                    onSelect={() => applyTheme(item.value)}
                  >
                    <Icon className="size-4 text-muted-foreground" />
                    <span>{item.label}</span>
                    {theme === item.value && (
                      <CommandShortcut>Active</CommandShortcut>
                    )}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </>
        )}
      </CommandList>
      <div className="flex h-8 items-center justify-between border-t border-border bg-muted/40 px-3 text-11 text-muted-foreground select-none">
        <span>
          {activeProjectId
            ? `Scope: ${activeSpace.projectName || 'Project Space'}`
            : 'Scope: Personal Space'}
        </span>
        <div className="hidden sm:flex items-center gap-3">
          <span>↑↓ Navigate</span>
          <span>↵ Open</span>
        </div>
      </div>
    </CommandDialog>
  );
}

export default GlobalCommandPalette;
