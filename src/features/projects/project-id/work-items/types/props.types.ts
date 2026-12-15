import type React from "react";
import type { LucideIcon } from "lucide-react";
import type {
  Item, Column, State, StateGroup, Priority, Relation, RelationType, Filters,
  Project, ProjectMember, ActivityLog, ViewMode, ItemDetailDisplayMode, ModalState,
  CreateItemInput, UpdateItemInput, ItemMutationInput, SubItem, SubItemMinimalData,
  Attachments, AttachPageItem, AttachPaperItem, AttachFileItem, AttachLinkItem,
  UserMinimal, ItemHandlers, BaseViewProps,
} from "./domain.types";
import type {
  DisplayOptions, GroupByOption, SubGroupByOption, OrderByOption,
  DisplayPropertyKey,
} from "./constants";
import type {
  Label, AttachCenterData, TablePropertyKey, TablePropertyConfig, DueDateFilterOption,
} from "./view.types";

export interface DeleteModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item?: Item | null;
  onConfirm: () => void | Promise<void>;
  isDeleting?: boolean;
}

export interface RelationsProps {
  relations?: Relation[];
  currentItemId?: string;
  currentWorkItemId?: string;
  availableItems?: Item[];
  columns?: Column[];
  openModal?: boolean;
  onOpenModalChange?: (open: boolean) => void;
  hideWhenEmpty?: boolean;
  onAddRelation: (relation: Relation) => void;
  onRemoveRelation: (relationId: string, targetId?: string) => void;
  onSelectItem?: (item: Item) => void;
  isReadOnly?: boolean;
}

// Picker Types
export interface RangeDatePickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  startDate: string | null;
  dueDate: string | null;
  onApplyDates: (payload: {
    startDate: string | null;
    dueDate: string | null;
  }) => void;
  actionBtnClass?: string;
  label?: React.ReactNode;
  children?: React.ReactNode;
  isReadOnly?: boolean;
}

export interface SingleDatePickerProps {
  label: string;
  date: string;
  onSelectDate: (dateString: string) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  actionBtnClass?: string;
  variant?: 'outline' | 'ghost' | 'default' | 'secondary';
  disabled?: boolean;
  isReadOnly?: boolean;
  children?: React.ReactNode;
}

export interface LabelPickerProps {
  projectId?: string;
  labels?: string[] | Label[];
  setLabels?: React.Dispatch<React.SetStateAction<string[]>>;
  actionBtnClass?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  isReadOnly?: boolean;
  iconOnly?: boolean;
  children?: React.ReactNode;
  selectedLabelIds?: string[];
  onToggleLabel?: (labelId: string) => void;
  onCreateLabel?: (name: string, color?: string) => Promise<Label | null | void>;
}

export interface MemberPickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assigneeId?: string | null;
  setAssigneeId?: (id: string | null) => void;
  assigneeIds?: string[];
  setAssigneeIds?: (ids: string[]) => void;
  members: ProjectMember[];
  actionBtnClass?: string;
  triggerLabel?: string;
  isMulti?: boolean;
  disabled?: boolean;
  isReadOnly?: boolean;
  selectedMemberIds?: string[];
  onToggleMember?: (memberId: string) => void;
  children?: React.ReactNode;
}

export interface ParentPickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  parentId?: string | null;
  setParentId?: (parentId: string | null) => void;
  items?: Item[];
  actionBtnClass?: string;
  isReadOnly?: boolean;
  currentParentId?: string | null;
  currentItemId?: string | null;
  availableItems?: Item[];
  onSelectParent?: (parentId: string | null) => void;
  children?: React.ReactNode;
}

export interface PriorityPickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  priority: Priority;
  setPriority?: (priority: Priority) => void;
  onSelectPriority?: (priority: Priority) => void;
  actionBtnClass?: string;
  isReadOnly?: boolean;
  defaultLabel?: string;
  children?: React.ReactNode;
}

export interface ProjectPickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project?: {
    id?: string;
    name?: string;
    identifier?: string;
    emoji?: string | null;
  } | null;
  projects?: Array<{ id: string; name?: string; identifier?: string; emoji?: string | null }>;
  onSelectProject: (project: { id: string; name?: string; identifier?: string }) => void;
  disabled?: boolean;
  currentProjectId?: string;
  children?: React.ReactNode;
  actionBtnClass?: string;
  isReadOnly?: boolean;
}

export interface StatePickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  columnId?: string;
  setColumnId?: (columnId: string) => void;
  currentStateId?: string;
  columns?: Column[];
  onSelectState?: (stateId: string) => void;
  actionBtnClass?: string;
  isReadOnly?: boolean;
  children?: React.ReactNode;
}

// Topbar & Layout Types
export type AssigneeFilterOption = {
  id: string;
  name: string;
  avatar?: string;
};

export interface UseTopbarOptions {
  items?: Item[];
  workItems?: Item[];
  columns?: Column[];
  selectedColumnIds?: string[];
  onColumnFilterChange?: (colIds: string[]) => void;
  assignees?: AssigneeFilterOption[];
  members?: ProjectMember[];
  selectedAssigneeIds?: string[];
  onAssigneeFilterChange?: (userIds: string[]) => void;
  initialViewMode?: ViewMode;
  initialFilters?: Filters | Record<string, unknown>;
  projectId?: string;
  isReadOnly?: boolean;
}

export interface TopbarProps {
  projectId?: string;
  project?: {
    id?: string;
    name: string;
    avatar?: string | null;
    modules?: string[];
  };
  projectModules?: string[];
  title?: string;
  icon?: React.ComponentType<{ className?: string }>;
  Icon?: React.ComponentType<{ className?: string }>;
  count?: number;
  items?: Item[];
  labels?: Label[];
  viewMode: ViewMode;
  onViewChange?: (mode: ViewMode) => void;
  onViewModeChange?: (mode: ViewMode) => void;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  columns?: Column[];
  selectedColumnIds?: string[];
  onColumnFilterChange?: (colIds: string[]) => void;
  onToggleColumn?: (colId: string) => void;
  assignees?: AssigneeFilterOption[];
  members?: ProjectMember[];
  selectedAssigneeIds?: string[];
  onAssigneeFilterChange?: (userIds: string[]) => void;
  onToggleAssignee?: (userId: string) => void;
  selectedPriorities?: Priority[];
  onTogglePriority?: (priority: Priority) => void;
  dueDateFilter?: DueDateFilterOption;
  onDueDateFilterChange?: (opt: DueDateFilterOption) => void;
  onClearAllFilters?: () => void;
  totalActiveFilters?: number;
  filters?: Filters;
  onFilterChange?: (filters: Filters) => void;
  onResetFilters?: () => void;
  filterCounts?: number;
  hasActiveFilters?: boolean;
  onToggleFilter?: <K extends keyof Filters>(key: K, item: Filters[K] extends (infer E)[] ? E : string) => void;
  onRemoveFilter?: <K extends keyof Filters>(key: K, item?: Filters[K] extends (infer E)[] ? E : string) => void;
  displayOptions?: DisplayOptions;
  onDisplayOptionsChange?: (options: DisplayOptions) => void;
  onPropertyToggle?: (key: DisplayPropertyKey, value: boolean) => void;
  displayOpen?: boolean;
  onDisplayOpenChange?: (open: boolean) => void;
  extraControls?: React.ReactNode;
  onUpdateDisplayOption?: <K extends keyof DisplayOptions>(
    key: K,
    value: DisplayOptions[K]
  ) => void;
  onOpenAnalytics?: () => void;
  onAddItem?: (columnId?: string) => void;
  showArchived?: boolean;
  onToggleArchived?: () => void;
  isLoading?: boolean;
  isReadOnly?: boolean;
  className?: string;
}

export interface BulkActionBarProps {
  projectId?: string;
  selectedIds?: string[];
  totalCount: number;
  columns: Column[];
  members: ProjectMember[];
  labels?: Array<{ id: string; name: string; color?: string }>;
  onClearSelection: () => void;
  onUpdateState: (columnId: string) => void;
  onUpdatePriority: (priority: Priority) => void;
  onUpdateAssignee: (assigneeId: string | null) => void;
  onUpdateDueDate: (dueDate: string | null) => void;
  onAddLabel?: (labelId: string) => void;
  onRemoveLabel?: (labelId: string) => void;
  onClearLabels?: () => void;
  onDeleteSelected: () => void;
  onArchiveSelected?: () => void;
  onRestoreSelected?: () => void;
  isArchivedView?: boolean;
  isUpdating?: boolean;
}

export interface DisplayPopoverProps {
  displayOptions: DisplayOptions;
  onDisplayOptionsChange?: (options: DisplayOptions) => void;
  onPropertyToggle?: (key: DisplayPropertyKey, value: boolean) => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onUpdateOption?: <K extends keyof DisplayOptions>(
    key: K,
    value: DisplayOptions[K]
  ) => void;
  viewMode?: ViewMode;
  columns?: Column[];
  compact?: boolean;
  onResetOptions?: () => void;
}

export interface ViewContainerProps {
  viewMode: string;
  isArchivedEmpty: boolean;
  isProjectEmpty: boolean;
  hasActiveFilters?: boolean;
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  onLoadMore?: () => void;
  onClearAllFilters?: () => void;
  onDisableArchived?: () => void;
  onCreateItemFromEmpty: () => void;
  isReadOnly?: boolean;
  projectId: string;
  activeFilteredItems: Item[];
  itemsByColumnId: Map<string, Item[]>;
  visibleColumns: Column[];
  columns: Column[];
  displayOptions: DisplayOptions;
  currentUserId?: string | null;
  members: ProjectMember[];
  labels?: Label[];
  labelMap?: Map<string, { id: string; name: string; color?: string }>;
  selectedIds: string[];
  onToggleSelect: (id: string) => void;
  onSelectAll: ((ids?: string[]) => void) | (() => void);
  onOpenAddDialog: (
    columnIdOrOptions: string | { columnId?: string; title?: string; dueDate?: string; lane?: { subGroupBy?: string; laneId?: string } },
    titleArg?: string,
    extraArg?: string | { subGroupBy?: string; laneId?: string }
  ) => void;
  onOpenEditDialog: (card: Item) => void;
  onDeleteItem: (card: Item) => void;
  onDuplicateItem: (card: Item) => void;
  onMoveItem: (
    workItemId: string,
    newColumnId: string,
    laneData?: { subGroupBy?: string; laneId?: string; sourceLaneId?: string },
    sourceColumnId?: string
  ) => void;
  onReorderItem: (workItemId: string, newColumnId: string, rank: number, sourceColumnId?: string) => void;
  onQuickUpdateItem: (itemId: string, data: Partial<Item>) => void;
  onQuickUpdateItemFromCard: (item: { id: string } & Partial<Item>) => void;
  onAssignExistingItemsToDate: (
    itemIds: string[],
    dueDate: string,
    quiet?: boolean,
    startDate?: string | null
  ) => void;
  updateDisplayProperty: (property: DisplayPropertyKey, value: boolean) => void;
  onDisplayOptionsChange?: (options: DisplayOptions) => void;
}

export interface AnalyticsDrawerProps {
  open?: boolean;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  onClose?: () => void;
  items?: Item[];
  columns?: Column[];
  members?: ProjectMember[];
  assignees?: (AssigneeFilterOption | ProjectMember)[];
  project?: Project;
  projectId?: string;
  projectName?: string;
  [key: string]: unknown;
}

export interface FilterDropdownProps {
  items?: Item[];
  columns?: Column[];
  selectedColumnIds?: string[];
  onToggleColumn?: (columnId: string) => void;
  assignees?: AssigneeFilterOption[];
  members?: ProjectMember[];
  selectedAssigneeIds?: string[];
  onToggleAssignee?: (userId: string) => void;
  selectedPriorities?: Priority[];
  onTogglePriority?: (priority: Priority) => void;
  dueDateFilter?: DueDateFilterOption;
  onDueDateFilterChange?: (option: DueDateFilterOption) => void;
  totalActiveFilters?: number;
  onClearAll?: () => void;
  filters?: Filters;
  onFilterChange?: (filters: Filters) => void;
  onResetFilters?: () => void;
  onToggleFilter?: <K extends keyof Filters>(key: K, item: Filters[K] extends (infer E)[] ? E : string) => void;
  onRemoveFilter?: <K extends keyof Filters>(key: K, item?: Filters[K] extends (infer E)[] ? E : string) => void;
  labels?: Label[];
  compact?: boolean;
}

export interface FilterPillsBarProps {
  columns?: Column[];
  assignees?: AssigneeFilterOption[];
  members?: ProjectMember[];
  items?: Item[];
  totalFiltersCount?: number;
  totalActiveFilters?: number;
  onClearAll?: () => void;
  filters?: Filters;
  onFilterChange?: (filters: Filters) => void;
  onResetFilters?: () => void;
  onRemoveFilter?: <K extends keyof Filters>(key: K, item?: Filters[K] extends (infer E)[] ? E : string) => void;
  onToggleFilter?: <K extends keyof Filters>(key: K, item: Filters[K] extends (infer E)[] ? E : string) => void;
  selectedColumnIds?: string[];
  onRemoveColumn?: (colId: string) => void;
  selectedAssigneeIds?: string[];
  onRemoveAssignee?: (userId: string) => void;
  selectedPriorities?: Priority[];
  onRemovePriority?: (priority: Priority) => void;
  dueDateFilter?: DueDateFilterOption;
  onRemoveDueDate?: () => void;
  labels?: Label[];
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
}

export interface EmptyStateProps {
  viewMode?: ViewMode;
  hasFilters?: boolean;
  onClearFilters?: () => void;
  onCreateItem?: () => void;
  isReadOnly?: boolean;
}

// Hook Options Types
export interface UseGroupingOptions {
  items: Item[];
  columns: Column[];
  members?: ProjectMember[];
  labels?: Label[];
  labelMap?: Map<string, { id: string; name: string; color?: string }>;
  viewMode?: ViewMode;
  displayOptions: DisplayOptions;
  groupBy?: GroupByOption;
  subGroupBy?: SubGroupByOption;
}

export interface UseItemSelectionOptions {
  initialSelectedIds?: string[];
  onSelectionChange?: (selectedIds: string[]) => void;
  items?: Item[];
}

export interface UseRealtimeItemsOptions {
  projectId?: string;
  enabled?: boolean;
  onWorkItemCreated?: (item: Item) => void;
  onWorkItemUpdated?: (item: Item) => void;
  onWorkItemDeleted?: (itemId: string) => void;
  onStateReordered?: () => void;
}

export interface UseProjectOptions {
  projectId: string;
  params?: Record<string, string | string[] | number | boolean | undefined>;
}

// CPM Analysis Types
export type CpmDependencyType = 'FS' | 'SS' | 'FF' | 'SF';

export interface CpmEdge {
  fromId: string;
  toId: string;
  type: CpmDependencyType;
  lagDays?: number;
}

export interface CpmNode {
  id: string;
  title: string;
  durationDays: number;
  startDate?: Date | null;
  dueDate?: Date | null;
  earliestStart: number;
  earliestFinish: number;
  latestStart: number;
  latestFinish: number;
  slackDays: number;
  isCritical: boolean;
  predecessors: string[];
  successors: string[];
}

export interface CpmAnalysisResult {
  nodes: Map<string, CpmNode>;
  criticalPathItemIds: Set<string>;
  criticalEdges: Set<string>;
  violatedEdges?: Set<string>;
  hasCycle: boolean;
  cycleNodeIds: string[];
  projectDurationDays: number;
  topologicalOrder: string[];
}

export interface ServerCpmNodeDto {
  id: string;
  title: string;
  durationDays: number;
  es: number;
  ef: number;
  ls: number;
  lf: number;
  totalFloat: number;
  freeFloat: number;
  isCritical: boolean;
  predecessors: string[];
  successors: string[];
  hasActualDates: boolean;
}

export interface ServerCpmAnalysisDto {
  nodes: Record<string, ServerCpmNodeDto>;
  criticalPathItemIds: string[];
  criticalEdges: string[];
  violatedEdges: string[];
  hasCycle: boolean;
  cycleNodeIds: string[];
  projectDurationDays: number;
  topologicalOrder: string[];
}

// Filter & Activity Entry Types
export type FilterQuery = Partial<Filters>;

export interface FilterItemConfig {
  id: string;
  label: string;
  icon?: React.ElementType;
}

export type ActivityEntry = {
  id: string;
  author: string;
  authorInitials: string;
  avatarUrl?: string | null;
  content: string;
  timestamp: string;
  createdAt?: number;
  kind?: 'comment' | 'system' | 'activity';
  reactionEmoji?: string;
  permissions?: {
    canEdit: boolean;
    canDelete: boolean;
  };
};

export type ActivitiesProps = {
  commentText: string;
  setCommentText: (text: string) => void;
  commentTextareaRef?: React.RefObject<HTMLTextAreaElement | null>;
  onSaveComment: (content: string) => void;
  onUpdateComment: (commentId: string, content: string) => void;
  onDeleteComment: (commentId: string) => void;
  onReactComment: (commentId: string, emoji: string) => void;
  attachmentLinks?: Array<{ name: string; url: string }>;
  commentFocusToken?: number;
  commentCaretPosition?: number;
  onCommentCaretChange?: (position: number) => void;
  canComment?: boolean;
  isSavingComment?: boolean;
  isUpdatingComment?: boolean;
  showDetailActivity?: boolean;
  setShowDetailActivity?: (show: boolean | ((prev: boolean) => boolean)) => void;
  activityLoading?: boolean;
  activityError?: boolean;
  activities: ActivityEntry[];
  isReadOnly?: boolean;
};

export type ActivityTab = 'all' | 'activity' | 'comments' | 'history';




