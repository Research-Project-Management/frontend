import type React from "react";
import type { LucideIcon } from "lucide-react";
import type {
  Item, Column, State, StateGroup, Priority, Relation, RelationType, Filters,
  Project, ProjectMember, ActivityLog, ViewMode, ItemDetailDisplayMode, ModalState,
  CreateItemInput, UpdateItemInput, ItemMutationInput, SubItem, SubItemMinimalData,
  Attachment, Attachments, AttachPageItem, AttachPaperItem, AttachFileItem, AttachLinkItem,
  AttachPageInput, AttachPaperInput, AttachFileInput, AttachLinkInput, UserMinimal,
  ItemHandlers, BaseViewProps, ProjectItemsData,
} from "./domain.types";
import type { DisplayOptions, DisplayPropertyKey, OrderByOption } from "./constants";

export type DueDateFilterOption = 'all' | 'overdue' | 'this_week' | 'no_date';

export const DEFAULT_FILTERS: Filters = {
  search: '',
  state: [],
  state_group: [],
  priority: [],
  assignees: [],
  mentions: [],
  created_by: [],
  labels: [],
  attach: [],
  items: [],
  work_items: [],
  parent: [],
  due_date: [],
  start_date: [],
  created_at: [],
  updated_at: [],
};

// ── Work Item Label Types (Entity only - No CRUD in work-items) ─────────────

export interface Label {
  id: string;
  name: string;
  color?: string;
  description?: string | null;
  projectId?: string;
  parentId?: string | null;
  sortOrder?: number;
  type?: string;
  createdAt?: string;
  updatedAt?: string;
}


// ── 7. View, Modal, Picker, Filter, Topbar, Hook & CPM Types ─────────────────

// List View Types
export interface ItemRowProps {
  item: Item;
  columns: Column[];
  projectStates?: Column[];
  currentColumn?: Column;
  isSelected?: boolean;
  onToggleSelect?: (id: string) => void;
  onEditItem: (item: Item) => void;
  onDuplicateItem: (item: Item) => void;
  onDeleteItem: (item: Item) => void;
  onMoveItem: (itemId: string, targetColumnId: string) => void;
  onUpdateItem?: (id: string, data: Partial<Item>) => void;
  displayOptions?: DisplayOptions;
  members?: ProjectMember[];
  labelMap?: Map<string, ItemCardLabel>;
  currentUserId?: string | null;
  isDragging?: boolean;
  isReadOnly?: boolean;
  isChildrenExpanded?: boolean;
  onToggleExpandChildren?: (itemId: string) => void;
}

export interface SortableItemRowProps extends ItemRowProps {
  onUpdateChildItem?: (parentItem: Item, childItem: SubItem, subIndex: number, data: Partial<SubItem>) => void;
  onDeleteChildItem?: (parentItem: Item, childItemId: string, subIndex: number) => void;
  onAddChildItem?: (parentItemId: string, title: string) => void;
}

export interface ChildItemRowProps {
  childItem: SubItem;
  parentItem: Item;
  index: number;
  columns: Column[];
  projectStates?: Column[];
  members?: ProjectMember[];
  isReadOnly?: boolean;
  onEditItem: (item: Item) => void;
  onUpdateChildItem?: (parentItem: Item, childItem: SubItem, subIndex: number, data: Partial<SubItem>) => void;
  onDeleteChildItem?: (parentItem: Item, childItemId: string, subIndex: number) => void;
}

export interface GroupRowProps {
  group: {
    key: string;
    label: string;
    color?: string;
    column: Column;
    items: Item[];
  };
  columns: Column[];
  projectStates?: Column[];
  isExpanded: boolean;
  onToggleExpand: (key: string) => void;
  quickAddKey: string | null;
  setQuickAddKey: (key: string | null) => void;
  onAddItem: (columnId: string, title?: string) => void;
  onEditItem: (item: Item) => void;
  onDuplicateItem: (item: Item) => void;
  onDeleteItem: (item: Item) => void;
  onMoveItem: (itemId: string, targetColumnId: string) => void;
  onUpdateItem?: (itemId: string, data: Partial<Item>) => void;
  displayOptions?: DisplayOptions;
  members?: ProjectMember[];
  labelMap?: Map<string, ItemCardLabel>;
  currentUserId?: string | null;
  selectedIds?: string[];
  onToggleSelect?: (id: string) => void;
  onSelectAll?: (ids: string[]) => void;
  isReadOnly?: boolean;
  projectPrefix?: string;
  expandedChildParentIds?: Set<string>;
  onToggleExpandChildren?: (itemId: string) => void;
  onUpdateChildItem?: (parentItem: Item, childItem: SubItem, subIndex: number, data: Partial<SubItem>) => void;
  onDeleteChildItem?: (parentItem: Item, childItemId: string, subIndex: number) => void;
  onAddChildItem?: (parentItemId: string, title: string) => void;
}

export interface ListViewProps extends BaseViewProps, ItemHandlers {
  items?: Item[];
  columns: Column[];
  projectStates?: Column[];
  itemsByColumnId?: Map<string, Item[]> | Record<string, Item[]>;
  labelMap?: Map<string, ItemCardLabel>;
  onAddItem: (columnId: string, title?: string) => void;
  onUpdateItem?: (id: string, data: Partial<Item>) => void;
  onReorderItem?: (itemId: string, newColumnId: string, rank: number, sourceColumnId?: string) => void;
  isAddingItem?: boolean;
  projectId: string;
  selectedIds?: string[];
  onToggleSelect?: (id: string) => void;
  onSelectAll?: ((ids?: string[]) => void) | (() => void);
  members?: ProjectMember[];
}

// Table View Types
export type TablePropertyKey =
  | 'state'
  | 'priority'
  | 'assignees'
  | 'dueDate'
  | 'labels'
  | 'startDate'
  | 'createdOn'
  | 'createdBy'
  | 'updatedOn'
  | 'attachment'
  | 'subItemCount'
  | 'link';

export type TableSortField =
  | 'identifier'
  | 'title'
  | 'state'
  | 'priority'
  | 'dueDate'
  | 'startDate'
  | 'createdOn'
  | 'updatedOn';

export type TableSortOrder = 'asc' | 'desc';

export interface TablePropertyConfig {
  key: TablePropertyKey;
  label: string;
  icon: React.ElementType;
  defaultVisible: boolean;
  minWidth: number;
}

export interface TableViewProps extends BaseViewProps, ItemHandlers {
  items?: Item[];
  itemsByColumnId?: Map<string, Item[]> | Record<string, Item[]>;
  columns: Column[];
  projectStates?: Column[];
  projectId?: string;
  members?: ProjectMember[];
  labels?: Label[];
  labelMap?: Map<string, ItemCardLabel>;
  selectedIds?: string[];
  onToggleSelect?: (id: string) => void;
  onSelectAll?: ((ids?: string[]) => void) | (() => void);
  onAddItem: (columnId: string, title?: string, dueDate?: string) => void;
  onUpdateItem?: (item: { id: string } & Partial<Item>) => void;
  onToggleDisplayProperty?: (key: DisplayPropertyKey, value: boolean) => void;
  onUpdateSort?: (orderBy: OrderByOption, orderDirection: 'asc' | 'desc') => void;
}

export interface ColumnPropertiesPopoverProps {
  visibleProperties: Record<TablePropertyKey, boolean>;
  onToggleProperty: (key: TablePropertyKey) => void;
  compact?: boolean;
}

// Kanban View Types
export type ItemCardLabel = {
  id: string;
  name: string;
  color?: string;
};

export type CardMetadataItem = {
  key: string;
  icon: LucideIcon;
  label: string;
  text: string;
};

export interface UseKanbanOptions {
  items?: Item[];
  workItems?: Item[];
  columns: Column[];
  onMoveItem?: (
    cardId: string,
    targetColumnId: string,
    laneData?: { subGroupBy?: string; laneId?: string; sourceLaneId?: string },
    sourceColumnId?: string,
  ) => void;
  onReorderItem?: (workItemId: string, targetColumnId: string, rank: number, sourceColumnId?: string) => void;
  isReadOnly?: boolean;
  subGroupBy?: string;
  groupBy?: string;
  itemsByColumnId?: Map<string, Item[]>;
}

export interface UseCardOptions {
  card: Item;
  isReadOnly?: boolean;
  columns?: Column[];
  onMoveItem?: (cardId: string, newColumnId: string) => void;
  labelMap?: Map<string, ItemCardLabel>;
  currentUserId?: string | null;
  currentUserAvatar?: string;
  onEdit?: (card: Item) => void;
  onDuplicate?: (card: Item) => void;
  onDelete?: (card: Item) => void;
}

export interface SwimlaneDef {
  id: string;
  title: string;
  color?: string;
  icon?: React.ReactNode;
}

export interface CardProps {
  card: Item;
  columns?: Column[];
  projectStates?: Column[];
  displayOptions?: DisplayOptions;
  labelMap?: Map<string, ItemCardLabel>;
  currentUserId?: string | null;
  currentUserAvatar?: string;
  members?: ProjectMember[];
  onEdit?: (card: Item) => void;
  onDuplicate?: (card: Item) => void;
  onDelete?: (card: Item) => void;
  onMoveItem?: (cardId: string, newColumnId: string) => void;
  onUpdateItem?: (cardId: string, data: Partial<Item>) => void;
  isReadOnly?: boolean;
  isDragging?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (itemId: string) => void;
}

export interface ColumnProps extends BaseViewProps, Partial<ItemHandlers> {
  column: Column;
  cards: Item[];
  columns?: Column[];
  projectStates?: Column[];
  droppableId?: string;
  laneId?: string;
  subGroupBy?: string;
  labelMap?: Map<string, ItemCardLabel>;
  onAddItem?: (columnId: string, title?: string, swimlaneData?: { subGroupBy?: string; laneId?: string }) => void;
  onUpdateItem?: (itemId: string, data: Partial<Item>) => void;
}

export interface BoardViewProps extends BaseViewProps, Partial<ItemHandlers> {
  items?: Item[];
  itemsByColumnId?: Map<string, Item[]>;
  columns: Column[];
  projectStates?: Column[];
  labelMap?: Map<string, ItemCardLabel>;
  onAddItem?: (columnId: string, title?: string, swimlaneData?: { subGroupBy?: string; laneId?: string }) => void;
  onMoveItem?: (
    itemId: string,
    newColumnId: string,
    laneData?: { subGroupBy?: string; laneId?: string; sourceLaneId?: string },
    sourceColumnId?: string,
  ) => void;
  onReorderItem?: (itemId: string, newColumnId: string, rank: number, sourceColumnId?: string) => void;
  onUpdateItem?: (itemId: string, data: Partial<Item>) => void;
}


// Timeline View Types
export type TimelineZoom = 'week' | 'month' | 'quarter';

export interface TimelineColumn {
  id: string;
  startDate: Date;
  endDate: Date;
  isCurrent: boolean;
  isWeekend?: boolean;
  isWeekStart?: boolean;
  weekLabel?: string;
  primaryLabel: string;
  secondaryLabel?: string;
  width: number;
}

export interface TimelineTier1Group {
  id: string;
  label: string;
  subLabel?: string;
  isCurrent?: boolean;
  startIndex: number;
  spanCount: number;
  width: number;
}

export interface TimelineBarData {
  item: Item;
  hasDates: boolean;
  pixelLeft: number;
  pixelWidth: number;
  durationDays: number;
  durationLabel: string;
  effectiveStart?: Date;
  effectiveDue?: Date;
}

export type DepLineType = 'FS' | 'SS' | 'FF' | 'SF' | 'violated' | 'critical' | 'normal';

export interface DependencyLine {
  fromItemId: string;
  toItemId: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  type: DepLineType;
  dependencyType?: 'FS' | 'SS' | 'FF' | 'SF';
  status?: 'violated' | 'critical' | 'normal';
  violated: boolean;
  isCritical?: boolean;
}

export interface TimelineViewProps extends BaseViewProps, ItemHandlers {
  items?: Item[];
  columns: Column[];
  projectStates?: Column[];
  projectId?: string;
  members?: ProjectMember[];
  labels?: Label[];
  labelMap?: Map<string, ItemCardLabel>;
  onAddItem: (columnId: string, title?: string, dueDate?: string) => void;
  onUpdateItem?: (itemId: string, data: Partial<Item>) => void;
  onReorderItem?: (workItemId: string, targetColumnId: string, rank: number, sourceColumnId?: string) => void;
  isReadOnly?: boolean;
}

// Calendar View Types
export type CalendarLayoutMode = 'month' | 'week';

export interface CalendarViewProps {
  items?: Item[];
  columns: Column[];
  projectId?: string;
  onAddItem: (columnId: string, title?: string, dueDate?: string) => void;
  onOpenItemDetail: (item: Item) => void;
  onAssignExistingItems?: (itemIds: string[], dueDate: string) => void;
  onDateChange?: (item: Item, dueDate: string) => void;
  isReadOnly?: boolean;
}

// Attachment Center Types
export type AttachCenterData = {
  pages?: AttachPageItem[];
  papers?: AttachPaperItem[];
  files?: Attachment[];
  links?: AttachLinkItem[];
};

export type AttachmentsProps = {
  attachments?: AttachCenterData | Attachment[];
  itemId?: string;
  workItemId?: string;
  projectId?: string;
  onRenameAttachment?: (attachmentId: string, newName: string) => void;
  onRemoveAttachment?: (attachmentId: string) => void;
  onAttachPage?: (page: { pageId: string; title: string }) => void;
  onDetachPage?: (pageId: string) => void;
  onAttachPaper?: (paper: { paperId: string; title: string; doi?: string; citationKey?: string }) => void;
  onDetachPaper?: (paperId: string) => void;
  onAttachFile?: (file: { name: string; url: string; size?: number; type?: string; fileId?: string }) => void;
  onAttachFiles?: (files: Array<{ name: string; url: string; size?: number; type?: string; fileId?: string }>) => void;
  onDetachFile?: (fileId: string) => void;
  onAttachLink?: (link: { title: string; url: string }) => void;
  onDetachLink?: (linkIndex: number | string) => void;
  onCommentAttachment?: (attachment: Attachment) => void;
  onDownloadAttachment?: (attachment: Attachment) => void;
  hideWhenEmpty?: boolean;
  openDialogType?: 'page' | 'paper' | 'link' | null;
  onOpenDialogTypeChange?: (type: 'page' | 'paper' | 'link' | null) => void;
  triggerFileUploadRef?: React.MutableRefObject<(() => void) | null>;
  isReadOnly?: boolean;
};

// Modal Types
export interface ModalsProps {
  modal: ModalState;
  onCloseModal: () => void;
  onSelectItem?: (item: Item) => void;
  columns: Column[];
  members: ProjectMember[];
  project?: Project;
  projectId: string;
  allItems: Item[];
  isSaving: boolean;
  isDeleting: boolean;
  isReadOnly?: boolean;
  onCreateItem: (data: ItemMutationInput & { createMore?: boolean }) => Promise<void> | void;
  onSaveItem: (data: ItemMutationInput, itemId?: string) => Promise<void> | void;
  onDeleteItem: () => void;
  onConfirmDelete: () => Promise<void> | void;
  onDuplicateItem: () => void;
  isAnalyticsOpen?: boolean;
  onCloseAnalytics?: () => void;
  analyticsItems?: Item[];
  analyticsAssignees?: ProjectMember[];
}

export type DetailModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item?: Partial<Item>;
  columns: Column[];
  project?: Project;
  members?: ProjectMember[];
  availableItems?: Item[];
  onSave: (data: ItemMutationInput, itemId?: string) => void;
  onSelectItem?: (item: Item) => void;
  onDelete?: () => void;
  onDuplicate?: () => void;
  onRestore?: () => void | Promise<void>;
  isReadOnly?: boolean;
};

export interface CreateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  columns?: Column[];
  members?: ProjectMember[];
  initialData?: Partial<Item>;
  project?: {
    id?: string;
    name?: string;
    identifier?: string;
    emoji?: string | null;
    icon?: string | null;
    modules?: string[];
  } | null;
  availableProjects?: Array<{ id: string; name: string }>;
  availableItems?: Item[];
  onSubmit: (data: ItemMutationInput & { createMore?: boolean }) => Promise<void> | void;
  isSubmitting?: boolean;
}

