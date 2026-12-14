'use client';

import { useState, useMemo, useCallback, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';

import type {
  Project,
  Priority,
  DisplayOptions,
  DueDateFilterOption,
  DisplayPropertyKey,
  Filters,
} from '@/features/projects/project-id/work-items/types/item.types';
import {
  DEFAULT_DISPLAY_OPTIONS,
  DEFAULT_FILTERS,
} from '@/features/projects/project-id/work-items/types/item.types';
import type {
  ViewMode,
  AssigneeFilterOption,
  UseTopbarOptions,
} from '@/features/projects/project-id/work-items/types/item.types';
import { useProjects } from '@/features/projects/shell/hooks/use-project';
import {
  ItemHelpers,
  resolveStateId,
  compareItems,
  ITEMS_VIEW_STORAGE_KEY,
  VALID_MODES,
  getDisplayOptionsStorageKey,
  getInitialDisplayOptions,
  PRIORITY_WEIGHT,
  countActiveFilters,
} from '@/features/projects/project-id/work-items/utils/item';
import {
  filterItems,
  serializeFiltersToQuery,
} from '@/features/projects/project-id/work-items/utils/filter';

export type { ViewMode, AssigneeFilterOption, UseTopbarOptions };

export function useTopbar({
  items: propItems,
  workItems: propWorkItems,

  columns = [],
  selectedColumnIds: propColIds,
  onColumnFilterChange: propOnColFilterChange,
  assignees: propUsers,
  members,
  selectedAssigneeIds: propUserIds,
  onAssigneeFilterChange: propOnUserFilterChange,
  initialFilters,
}: UseTopbarOptions = {}) {
  const items = useMemo(() => propItems || propWorkItems || [], [propItems, propWorkItems]);
  const { projectId } = useParams() as { projectId: string };
  const router = useRouter();
  const { projects = [] } = useProjects();


  // ── View & Display Options State (SSR-safe defaults) ──
  const [mode, setModeState] = useState<ViewMode>('board');
  const storageKey = useMemo(() => getDisplayOptionsStorageKey(projectId, mode), [projectId, mode]);
  const [displayOptions, setDisplayOptionsState] = useState<DisplayOptions>(() => ({
    ...DEFAULT_DISPLAY_OPTIONS,
    groupBy: 'state',
    showChildWorkItems: false,
  }));

  const setMode = useCallback((newMode: ViewMode) => {
    setModeState(newMode);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(ITEMS_VIEW_STORAGE_KEY, newMode);
      } catch (_err) {
        // Ignore storage errors in restricted browser environments
      }
    }
    // Switch display options to the target mode's layout preferences
    const modeOptions = getInitialDisplayOptions(projectId, newMode);
    setDisplayOptionsState(modeOptions);
  }, [projectId]);

  // Client-side hydration sync for saved view mode & display options
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let saved: ViewMode | null = null;
    try {
      saved = localStorage.getItem(ITEMS_VIEW_STORAGE_KEY) as ViewMode;
    } catch (_err) {
      // Ignore storage errors in restricted browser environments
    }
    const targetMode = saved && VALID_MODES.includes(saved) ? saved : 'board';
    if (targetMode !== 'board') {
      setModeState(targetMode);
    }
    setDisplayOptionsState(getInitialDisplayOptions(projectId, targetMode));
  }, [projectId]);

  // ── Unified Filter State ──────────────────────────────────────────────────
  const [localFilters, setFilters] = useState<Filters>(() => ({
    ...DEFAULT_FILTERS,
    ...(initialFilters || {}),
  }));

  // Derived filter state: derive controlled props directly without useEffect (rerender-derived-state-no-effect)
  const filters = useMemo<Filters>(
    () => ({
      ...localFilters,
      ...(propColIds !== undefined ? { state: propColIds } : {}),
      ...(propUserIds !== undefined ? { assignees: propUserIds } : {}),
    }),
    [localFilters, propColIds, propUserIds],
  );

  // ── Popover & Drawer Open States ──────────────────────────────────────────
  const [filterOpen, setFilterOpen] = useState(false);
  const [displayOpen, setDisplayOpen] = useState(false);

  const setDisplayOptions = useCallback((options: DisplayOptions) => {
    setDisplayOptionsState(options);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(storageKey, JSON.stringify(options));
      } catch (_err) {
        // Ignore storage errors in restricted browser environments
      }
    }
  }, [storageKey]);

  const updateDisplayProperty = useCallback((key: DisplayPropertyKey, value: boolean) => {
    setDisplayOptionsState((prev) => {
      const nextProps: DisplayOptions['properties'] & Record<string, boolean> = {
        ...prev.properties,
        [key]: value,
      };
      if (key === 'childWorkItemCount' || key === 'subWorkItemCount' || key === 'subItemCount') {
        nextProps.childWorkItemCount = value;
        nextProps.subWorkItemCount = value;
        nextProps.subItemCount = value;
      }
      if (key === 'attachmentCount' || key === 'attach' || key === 'attachment') {
        nextProps.attachmentCount = value;
        nextProps.attach = value;
        nextProps.attachment = value;
      }
      if (key === 'link' || key === 'dependencies') {
        nextProps.link = value;
        nextProps.dependencies = value;
      }
      const next: DisplayOptions = {
        ...prev,
        properties: nextProps,
      };
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch (_err) {
          // Ignore storage errors in restricted browser environments
        }
      }
      return next;
    });
  }, [storageKey]);



  // ── Dropdown Search States ────────────────────────────────────────────────
  const [projSearch, setProjSearch] = useState('');

  // ── Assignees List with Unassigned Option ─────────────────────────────────
  const assignees = useMemo(() => {
    const map = new Map<string, AssigneeFilterOption>();
    let hasUnassigned = false;

    // 1. If explicit propUsers provided, start with them
    if (propUsers && propUsers.length > 0) {
      for (const user of propUsers) {
        if (user.id !== '__unassigned__' && user.id !== 'unassigned') {
          map.set(user.id, user);
        } else {
          hasUnassigned = true;
        }
      }
    }

    // 2. Add project members
    if (Array.isArray(members) && members.length > 0) {
      for (const member of members) {
        const m = member as { id?: string; userId?: string; name?: string; avatar?: string; user?: { id?: string; name?: string; avatar?: string } };
        const id = m.userId || m.user?.id || m.id;
        if (!id) continue;
        const name = m.name || m.user?.name || 'Member';
        const avatar = m.avatar || m.user?.avatar || undefined;
        if (!map.has(id)) {
          map.set(id, { id, name, avatar });
        }
      }
    }

    // 3. Scan items for any assignees not already in map
    if (Array.isArray(items)) {
      for (const item of items) {
        const assignee = ItemHelpers.resolveAssignee(item);
        const assigneeUserId = ItemHelpers.resolveAssigneeId(item);

        if (assigneeUserId && assignee) {
          if (!map.has(assigneeUserId)) {
            map.set(assigneeUserId, {
              id: assigneeUserId,
              name: assignee.name || 'Unknown',
              avatar: assignee.avatar || undefined,
            });
          }
        } else if (!assigneeUserId) {
          hasUnassigned = true;
        }
      }
    }
    const list = Array.from(map.values()).sort((first, second) =>
      (first.name || '').localeCompare(second.name || '', 'vi')
    );
    if (hasUnassigned || list.length > 0) list.push({ id: '__unassigned__', name: 'Unassigned' });
    return list;
  }, [items, propUsers, members]);

  // ── Server Query Params & Stateless Optimistic Filtering ───────────────────
  const serverQueryParams = useMemo(
    () => serializeFiltersToQuery(filters, displayOptions),
    [filters, displayOptions],
  );

  const { orderBy, orderDirection } = displayOptions;

  const filteredItems = useMemo(() => {
    const rawItems = Array.isArray(items) ? items : [];
    if (rawItems.length === 0) return [];

    // When serverQueryParams is active, the backend already executed filtering
    // on the full dataset; avoid client-side double-filtering that could drop
    // valid server matches (e.g. timezone boundaries or full-text matches).
    const hasServerFilters = Object.keys(serverQueryParams).some(
      (key) => key !== 'orderBy' && key !== 'sort' && key !== 'orderDirection' && key !== 'order',
    );
    const result = hasServerFilters
      ? [...rawItems]
      : filterItems(rawItems, filters, '', columns, assignees);

    // Ordering (In-place sort on the newly allocated filtered array)
    result.sort((first, second) =>
      compareItems(first, second, orderBy, orderDirection, columns),
    );

    return result;
  }, [items, columns, filters, assignees, orderBy, orderDirection, serverQueryParams]);

  // ── Projects Search ───────────────────────────────────────────────────────
  const filteredProjects = useMemo(() => {
    if (!Array.isArray(projects)) return [];
    return (projects as Project[]).filter((project) =>
      (project?.name || '').toLowerCase().includes((projSearch || '').toLowerCase()),
    );
  }, [projects, projSearch]);

  const activeCols = useMemo(() => {
    if (!Array.isArray(columns)) return [];
    return columns.filter((column) => filters.state.includes(resolveStateId(column)));
  }, [columns, filters.state]);

  const activeUsers = useMemo(() => {
    if (!Array.isArray(assignees)) return [];
    return assignees.filter((assignee) => filters.assignees.includes(assignee.id));
  }, [assignees, filters.assignees]);

  // Total active filter counts across all criteria
  const totalFilters = useMemo(() => countActiveFilters(filters), [filters]);

  // ── Filter Mutation Actions ───────────────────────────────────────────────
  const toggleFilterItem = useCallback(
    <K extends keyof Filters>(key: K, item: Filters[K] extends (infer E)[] ? E : string) => {
      setFilters((prev) => {
        const arr = ((prev[key] as unknown as typeof item[]) ?? []);
        const exists = arr.includes(item);
        const nextArr = exists ? arr.filter((itemElement) => itemElement !== item) : [...arr, item];
        const next = { ...prev, [key]: nextArr };

        if (key === 'state' && propOnColFilterChange) propOnColFilterChange(nextArr as string[]);
        if (key === 'assignees' && propOnUserFilterChange) propOnUserFilterChange(nextArr as string[]);

        return next;
      });
    },
    [propOnColFilterChange, propOnUserFilterChange],
  );

  const removeFilterItem = useCallback(
    <K extends keyof Filters>(key: K, item?: Filters[K] extends (infer E)[] ? E : string) => {
      setFilters((prev) => {
        if (item === undefined) {
          const next = { ...prev, [key]: [] };
          if (key === 'state' && propOnColFilterChange) propOnColFilterChange([]);
          if (key === 'assignees' && propOnUserFilterChange) propOnUserFilterChange([]);
          return next;
        }
        const arr = ((prev[key] as unknown as typeof item[]) ?? []);
        const nextArr = arr.filter((itemElement) => itemElement !== item);
        const next = { ...prev, [key]: nextArr };
        if (key === 'state' && propOnColFilterChange) propOnColFilterChange(nextArr as string[]);
        if (key === 'assignees' && propOnUserFilterChange) propOnUserFilterChange(nextArr as string[]);
        return next;
      });
    },
    [propOnColFilterChange, propOnUserFilterChange],
  );

  const clearAllFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
    if (propOnColFilterChange) propOnColFilterChange([]);
    if (propOnUserFilterChange) propOnUserFilterChange([]);
  }, [propOnColFilterChange, propOnUserFilterChange]);

  const setCols = useCallback(
    (newCols: string[]) => {
      setFilters((prev) => ({ ...prev, state: newCols }));
      if (propOnColFilterChange) propOnColFilterChange(newCols);
    },
    [propOnColFilterChange],
  );

  const setUsers = useCallback(
    (newUsers: string[]) => {
      setFilters((prev) => ({ ...prev, assignees: newUsers }));
      if (propOnUserFilterChange) propOnUserFilterChange(newUsers);
    },
    [propOnUserFilterChange],
  );

  const toggleCol = useCallback(
    (id: string) => {
      toggleFilterItem('state', id);
    },
    [toggleFilterItem],
  );

  const toggleUser = useCallback(
    (id: string) => {
      toggleFilterItem('assignees', id);
    },
    [toggleFilterItem],
  );

  const togglePriority = useCallback(
    (priority: Priority) => {
      toggleFilterItem('priority', priority);
    },
    [toggleFilterItem],
  );

  const removeColumnFilter = useCallback(
    (id: string) => {
      removeFilterItem('state', id);
    },
    [removeFilterItem],
  );

  const removeAssigneeFilter = useCallback(
    (id: string) => {
      removeFilterItem('assignees', id);
    },
    [removeFilterItem],
  );

  const removePriorityFilter = useCallback(
    (priority: Priority) => {
      removeFilterItem('priority', priority);
    },
    [removeFilterItem],
  );

  const setDueDateFilter = useCallback((option: DueDateFilterOption) => {
    setFilters((prev) => ({
      ...prev,
      due_date: option === 'all' ? [] : [option],
    }));
  }, []);

  const removeDueDateFilter = useCallback(() => {
    removeFilterItem('due_date');
  }, [removeFilterItem]);

  const selectProject = useCallback(
    (project: Project) => {
      if (project.id === projectId) return;
      router.push(`/projects/${project.id}/work-items`);
    },
    [projectId, router],
  );

  const state = useMemo(
    () => ({
      viewMode: mode,
      filters,
      serverQueryParams,
      selectedColumnIds: filters.state,
      selectedAssigneeIds: filters.assignees,
      selectedPriorities: filters.priority,
      dueDateFilter: (filters.due_date[0] as DueDateFilterOption) || 'all',
      items: filteredItems,
      filteredItems,
      assignees,
      activeColumns: activeCols,
      activeAssignees: activeUsers,
      totalActiveFilters: totalFilters,
      hasActiveFilters: totalFilters > 0,
      projectSearch: projSearch,
      filterOpen,
      displayOpen,
      displayOptions,
      filteredProjects,
      currentModule: 'work-items',
      projectId,
    }),
    [
      mode,
      filters,
      serverQueryParams,
      filteredItems,
      assignees,
      activeCols,
      activeUsers,
      totalFilters,
      projSearch,
      filterOpen,
      displayOpen,
      displayOptions,
      filteredProjects,
      projectId,
    ]
  );

  const actions = useMemo(
    () => ({
      setViewMode: setMode,
      // Universal Filter Engine Actions
      setFilters,
      toggleFilterItem,
      removeFilterItem,
      clearAllFilters,
      // Filter Actions
      setSelectedColumnIds: setCols,
      setSelectedAssigneeIds: setUsers,
      toggleColumnFilter: toggleCol,
      toggleAssigneeFilter: toggleUser,
      togglePriorityFilter: togglePriority,
      setDueDateFilter,
      removeColumnFilter,
      removeAssigneeFilter,
      removePriorityFilter,
      removeDueDateFilter,
      setFilterOpen,
      setDisplayOpen,
      setDisplayOptions,
      updateDisplayProperty,
      setProjectSearch: setProjSearch,
      handleProjectClick: selectProject,
    }),
    [
      setMode,
      setFilters,
      toggleFilterItem,
      removeFilterItem,
      clearAllFilters,
      setCols,
      setUsers,
      toggleCol,
      toggleUser,
      togglePriority,
      setDueDateFilter,
      removeColumnFilter,
      removeAssigneeFilter,
      removePriorityFilter,
      removeDueDateFilter,
      setFilterOpen,
      setDisplayOpen,
      setDisplayOptions,
      updateDisplayProperty,
      setProjSearch,
      selectProject,
    ],
  );

  return { state, actions };
}
