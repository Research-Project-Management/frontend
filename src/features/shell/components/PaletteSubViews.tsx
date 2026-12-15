'use client';

import React, { useMemo } from 'react';
import { useParams, usePathname, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Check,
  Flag,
  Globe,
  Loader2,
  Monitor,
  Moon,
  Sun,
  User,
} from 'lucide-react';
import {
  CommandGroup,
  CommandItem,
  CommandShortcut,
} from '@/shared/components/ui/command';
import { ProjectAvatar } from '@/shared/components/icons';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import { useTheme, type Theme } from '@/shared/providers/theme-provider';
import { useProjects } from '@/features/projects/shell/hooks/use-project';
import { MilestoneService } from '@/features/projects/project-id/milestones/services/milestone.service';
import { getPersonalMilestones } from '@/features/projects/personal/services/personal-work.service';
import { useSpaceStore } from '../store/space.store';
import {
  resolvePersonalSwitchPath,
  resolveProjectSwitchPath,
} from '../lib/space-routing';
import {
  COMMON_TIMEZONE_OPTIONS,
  type ChordShortcut,
  type PaletteSubView,
} from '../search/palette-commands';
import type { SearchSpace } from '../search/search.types';

export function ChordBadge({ shortcut }: { readonly shortcut: ChordShortcut }) {
  return (
    <span className="ml-auto flex items-center gap-1 shrink-0 select-none" aria-hidden="true">
      <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-sm border border-border bg-background px-1.5 font-mono text-11 font-medium text-muted-foreground">
        {shortcut[0]}
      </kbd>
      <span className="text-11 text-muted-foreground">then</span>
      <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-sm border border-border bg-background px-1.5 font-mono text-11 font-medium text-muted-foreground">
        {shortcut[1]}
      </kbd>
    </span>
  );
}

interface PaletteSubViewListProps {
  readonly subView: Exclude<PaletteSubView, 'root'>;
  readonly space: SearchSpace;
  readonly query: string;
  readonly onClose: () => void;
}

const THEME_OPTIONS: ReadonlyArray<{
  readonly value: Theme;
  readonly label: string;
  readonly icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: 'system', label: 'System', icon: Monitor },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
];

interface NormalizedMilestoneOption {
  readonly id: string;
  readonly name: string;
  readonly projectId: string;
  readonly projectName?: string;
  readonly projectAvatar?: string | null;
}

export function PaletteSubViewList({
  subView,
  space,
  query,
  onClose,
}: PaletteSubViewListProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams<{ projectId?: string }>();

  const setPersonalSpace = useSpaceStore((s) => s.setPersonalSpace);
  const setProjectSpace = useSpaceStore((s) => s.setProjectSpace);
  const { projects = [], isLoading: isProjectsLoading } = useProjects();
  const { theme, setTheme, timezone, setTimezone } = useTheme();

  const spaceScopeId = space.kind === 'project' ? space.spaceId : null;
  const queryLower = query.trim().toLowerCase();

  const { data: milestoneOptions = [], isLoading: isMilestonesLoading } = useQuery<
    NormalizedMilestoneOption[]
  >({
    queryKey: ['command-palette-milestones', spaceScopeId],
    enabled: subView === 'milestones',
    staleTime: 30_000,
    queryFn: async () => {
      if (spaceScopeId) {
        const res = await MilestoneService.list(spaceScopeId);
        return (res.milestones ?? []).map((ms) => ({
          id: ms.id,
          name: ms.name,
          projectId: ms.projectId || spaceScopeId,
        }));
      }
      const res = await getPersonalMilestones();
      return (res.milestones ?? []).map((ms) => ({
        id: ms.id,
        name: ms.name,
        projectId: ms.projectId,
        projectName: ms.project?.name,
        projectAvatar: ms.project?.avatar,
      }));
    },
  });

  const activeProjects = useMemo(
    () =>
      projects.filter(
        (p) =>
          !p.isArchived &&
          (!queryLower ||
            p.name.toLowerCase().includes(queryLower) ||
            (p.identifier || '').toLowerCase().includes(queryLower)),
      ),
    [projects, queryLower],
  );

  const showPersonalOption =
    space.kind === 'project' &&
    (!queryLower || 'personal space'.includes(queryLower));

  const filteredMilestones = useMemo(
    () =>
      milestoneOptions.filter(
        (ms) =>
          !queryLower ||
          ms.name.toLowerCase().includes(queryLower) ||
          (ms.projectName || '').toLowerCase().includes(queryLower),
      ),
    [milestoneOptions, queryLower],
  );

  const filteredThemes = useMemo(
    () =>
      THEME_OPTIONS.filter(
        (opt) => !queryLower || opt.label.toLowerCase().includes(queryLower),
      ),
    [queryLower],
  );

  const filteredTimezones = useMemo(
    () =>
      COMMON_TIMEZONE_OPTIONS.filter(
        (tz) =>
          !queryLower ||
          tz.label.toLowerCase().includes(queryLower) ||
          tz.value.toLowerCase().includes(queryLower),
      ),
    [queryLower],
  );

  const renderEmpty = (title: string) => (
    <WorkspaceEmptyState
      variant="search"
      isCompact
      title={title}
      description={queryLower ? `No results for "${query.trim()}".` : undefined}
      className="py-8"
    />
  );

  if (subView === 'projects') {
    if (isProjectsLoading && projects.length === 0) {
      return (
        <div className="flex items-center justify-center py-10 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
        </div>
      );
    }

    if (!showPersonalOption && activeProjects.length === 0) {
      return renderEmpty('No matching projects');
    }

    const search = typeof window !== 'undefined' ? window.location.search : undefined;
    const currentProjectId =
      typeof params?.projectId === 'string' ? params.projectId : undefined;

    return (
      <CommandGroup heading="Projects">
        {showPersonalOption && (
          <CommandItem
            value="sub:space:personal"
            onSelect={() => {
              onClose();
              setPersonalSpace();
              const nextPath = resolvePersonalSwitchPath(pathname, search);
              if (nextPath) router.push(nextPath);
            }}
          >
            <User className="size-4 text-foreground shrink-0" />
            <span className="truncate">Personal space</span>
          </CommandItem>
        )}
        {activeProjects.map((proj) => {
          const isCurrent = space.kind === 'project' && space.spaceId === proj.id;
          return (
            <CommandItem
              key={proj.id}
              value={`sub:project:${proj.id}`}
              onSelect={() => {
                onClose();
                setProjectSpace({
                  id: proj.id,
                  name: proj.name,
                  avatar: proj.avatar,
                });
                const nextPath = resolveProjectSwitchPath(
                  pathname,
                  proj.id,
                  currentProjectId,
                  search,
                );
                if (nextPath) router.push(nextPath);
              }}
            >
              <ProjectAvatar
                avatar={proj.avatar}
                name={proj.name}
                id={proj.id}
                size="xs"
                className="size-4 rounded-[4px] shrink-0"
              />
              <span className="truncate">{proj.name}</span>
              {isCurrent ? (
                <Check className="ml-auto size-4 text-primary shrink-0" />
              ) : (
                proj.identifier && <CommandShortcut>{proj.identifier}</CommandShortcut>
              )}
            </CommandItem>
          );
        })}
      </CommandGroup>
    );
  }

  if (subView === 'milestones') {
    if (isMilestonesLoading && milestoneOptions.length === 0) {
      return (
        <div className="flex items-center justify-center py-10 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
        </div>
      );
    }

    if (filteredMilestones.length === 0) {
      return renderEmpty('No milestones found');
    }

    return (
      <CommandGroup heading="Milestones">
        {filteredMilestones.map((ms) => (
          <CommandItem
            key={ms.id}
            value={`sub:milestone:${ms.id}`}
            onSelect={() => {
              onClose();
              if (space.kind === 'personal' || space.spaceId !== ms.projectId) {
                setProjectSpace({
                  id: ms.projectId,
                  name: ms.projectName || 'Project',
                  avatar: ms.projectAvatar ?? null,
                });
              }
              router.push(`/projects/${ms.projectId}/milestones`);
            }}
          >
            <Flag className="size-4 text-foreground shrink-0" />
            <span className="truncate">{ms.name}</span>
            {ms.projectName && <CommandShortcut>{ms.projectName}</CommandShortcut>}
          </CommandItem>
        ))}
      </CommandGroup>
    );
  }

  if (subView === 'theme') {
    if (filteredThemes.length === 0) {
      return renderEmpty('No matching theme');
    }

    return (
      <CommandGroup heading="Theme">
        {filteredThemes.map((opt) => {
          const Icon = opt.icon;
          const isSelected = theme === opt.value;
          return (
            <CommandItem
              key={opt.value}
              value={`sub:theme:${opt.value}`}
              onSelect={() => {
                setTheme(opt.value);
                onClose();
              }}
            >
              <Icon className="size-4 text-foreground shrink-0" />
              <span className="truncate">{opt.label}</span>
              {isSelected && <Check className="ml-auto size-4 text-primary shrink-0" />}
            </CommandItem>
          );
        })}
      </CommandGroup>
    );
  }

  if (filteredTimezones.length === 0) {
    return renderEmpty('No matching timezone');
  }

  return (
    <CommandGroup heading="Timezone">
      {filteredTimezones.map((tz) => {
        const isSelected = timezone === tz.value;
        return (
          <CommandItem
            key={tz.value}
            value={`sub:tz:${tz.value}`}
            onSelect={() => {
              setTimezone(tz.value);
              onClose();
            }}
          >
            <Globe className="size-4 text-foreground shrink-0" />
            <span className="truncate">{tz.label}</span>
            {isSelected && <Check className="ml-auto size-4 text-primary shrink-0" />}
          </CommandItem>
        );
      })}
    </CommandGroup>
  );
}
