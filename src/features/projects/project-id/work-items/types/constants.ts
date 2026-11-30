import type { z } from "zod";
import type {
  prioritySchema,
  relationTypeSchema,
  stateSchema,
  stateGroupSchema,
} from "./schema.types";

type Priority = z.infer<typeof prioritySchema>;
type RelationType = z.infer<typeof relationTypeSchema>;
type State = z.infer<typeof stateSchema>;
type StateGroup = z.infer<typeof stateGroupSchema>;

export const RELATION_TYPE_CONFIG: Record<
  RelationType,
  { label: string; description: string; badgeColor: string }
> = {
  blocks: {
    label: "Blocks",
    description: "This work item blocks the other work item",
    badgeColor: "text-foreground bg-muted border-border",
  },
  blocked_by: {
    label: "Blocked by",
    description: "This work item is blocked by the other work item",
    badgeColor: "text-foreground bg-muted border-border",
  },
  relates_to: {
    label: "Relates to",
    description: "This work item is related to the other work item",
    badgeColor: "text-foreground bg-muted border-border",
  },
  duplicate_of: {
    label: "Duplicate of",
    description: "This issue is a duplicate of the other issue",
    badgeColor: "text-foreground bg-muted border-border",
  },
  duplicated_by: {
    label: "Duplicated by",
    description: "This issue is duplicated by the other issue",
    badgeColor: "text-foreground bg-muted border-border",
  },
  starts_before: {
    label: "Starts before",
    description: "This issue starts before the other issue",
    badgeColor: "text-foreground bg-muted border-border",
  },
  starts_after: {
    label: "Starts after",
    description: "This issue starts after the other issue",
    badgeColor: "text-foreground bg-muted border-border",
  },
  finishes_before: {
    label: "Finishes before",
    description: "This issue finishes before the other issue",
    badgeColor: "text-foreground bg-muted border-border",
  },
  finishes_after: {
    label: "Finishes after",
    description: "This issue finishes after the other issue",
    badgeColor: "text-foreground bg-muted border-border",
  },
  start_to_finish: {
    label: "Start to finish",
    description: "This issue starts before the other issue finishes",
    badgeColor: "text-foreground bg-muted border-border",
  },
  finish_to_start: {
    label: "Finish to start",
    description: "This issue finishes before the other issue starts",
    badgeColor: "text-foreground bg-muted border-border",
  },
  start_to_start: {
    label: "Start to start",
    description: "This issue starts with the other issue",
    badgeColor: "text-foreground bg-muted border-border",
  },
  finish_to_finish: {
    label: "Finish to finish",
    description: "This issue finishes with the other issue",
    badgeColor: "text-foreground bg-muted border-border",
  },
  implements: {
    label: "Implements",
    description: "This issue implements the other issue",
    badgeColor: "text-foreground bg-muted border-border",
  },
};

export const PRIORITY_THEME_COLORS: Record<Priority, string> = {
  urgent: "#CF222E",
  high: "#D97706",
  medium: "#9A6700",
  low: "#6E6E6E",
  none: "#9CA3AF",
} as const;

export const GROUP_DEFAULT_COLORS = {
  assignee: "#0969DA",
  label: "#0969DA",
  createdBy: "#0969DA",
  all: "#0969DA",
  unassigned: "#9CA3AF",
  noLabel: "#9CA3AF",
  unknown: "#9CA3AF",
} as const;

export const STATE_GROUPS: readonly StateGroup[] = [
  "backlog",
  "unstarted",
  "started",
  "completed",
  "cancelled",
] as const;

export const STATE_GROUP_CONFIG: Record<
  StateGroup,
  { label: string; defaultColor: string; description: string }
> = {
  backlog: {
    label: "Backlog",
    defaultColor: "#6B7280",
    description: "Unprioritized items awaiting scheduling",
  },
  unstarted: {
    label: "To Do",
    defaultColor: "#94A3B8",
    description: "Prioritized items ready to be worked on",
  },
  started: {
    label: "In Progress",
    defaultColor: "#D97706",
    description: "Items actively being worked on",
  },
  completed: {
    label: "Done",
    defaultColor: "#1A7F37",
    description: "Finished and accepted items",
  },
  cancelled: {
    label: "Cancelled",
    defaultColor: "#9CA3AF",
    description: "Abandoned, duplicate, or rejected items",
  },
};

export const DEFAULT_STATES: State[] = [
  {
    id: "backlog",
    name: "Backlog",
    title: "Backlog",
    group: "backlog",
    color: "#6B7280",
    accentColor: "#6B7280",
    sequence: 1000,
    isDefault: true,
    description: "Items awaiting prioritization and scheduling",
  },
  {
    id: "todo",
    name: "To Do",
    title: "To Do",
    group: "unstarted",
    color: "#94A3B8",
    accentColor: "#94A3B8",
    sequence: 2000,
    isDefault: false,
    description: "Items ready to be worked on",
  },
  {
    id: "in_progress",
    name: "In Progress",
    title: "In Progress",
    group: "started",
    color: "#D97706",
    accentColor: "#D97706",
    sequence: 3000,
    isDefault: false,
    description: "Items actively being worked on by assignees",
  },
  {
    id: "done",
    name: "Done",
    title: "Done",
    group: "completed",
    color: "#1A7F37",
    accentColor: "#1A7F37",
    sequence: 4000,
    isDefault: false,
    description: "Items completed and accepted",
  },
  {
    id: "cancelled",
    name: "Cancelled",
    title: "Cancelled",
    group: "cancelled",
    color: "#9CA3AF",
    accentColor: "#9CA3AF",
    sequence: 5000,
    isDefault: false,
    description: "Items abandoned, duplicate, or rejected",
  },
];


export const PRIORITY_CONFIG = {
  urgent: { label: "Urgent", color: "red" },
  high: { label: "High", color: "orange" },
  medium: { label: "Medium", color: "blue" },
  low: { label: "Low", color: "gray" },
  none: { label: "None", color: "transparent" },
} as const satisfies Record<Priority, { label: string; color: string }>;

// ── 6. Display Options & Filter Configurations ───────────────────────────────

export type DisplayPropertyKey =
  | 'id'
  | 'assignee'
  | 'startDate'
  | 'dueDate'
  | 'labels'
  | 'priority'
  | 'state'
  | 'childWorkItemCount'
  | 'subWorkItemCount'
  | 'subItemCount'
  | 'attachmentCount'
  | 'attachment'
  | 'link'
  | 'dependencies'
  | 'attach'
  | 'createdOn'
  | 'createdBy'
  | 'updatedOn';

export type GroupByOption =
  | 'state'
  | 'priority'
  | 'attach'
  | 'labels'
  | 'assignee'
  | 'createdBy'
  | 'none';

export type SubGroupByOption =
  | 'priority'
  | 'attach'
  | 'labels'
  | 'assignee'
  | 'createdBy'
  | 'none';

export type OrderByOption =
  | 'manual'
  | 'identifier'
  | 'title'
  | 'state'
  | 'createdAt'
  | 'updatedAt'
  | 'startDate'
  | 'dueDate'
  | 'priority';

export type OrderDirection = 'asc' | 'desc';

export interface DisplayOptions {
  properties: Record<DisplayPropertyKey, boolean>;
  groupBy: GroupByOption;
  subGroupBy: SubGroupByOption;
  orderBy: OrderByOption;
  orderDirection: OrderDirection;
  showEmptyGroups: boolean;
  showChildWorkItems: boolean;
  showSubWorkItems?: boolean;
}

export const DEFAULT_DISPLAY_OPTIONS: DisplayOptions = {
  properties: {
    id: true,
    assignee: true,
    startDate: false,
    dueDate: true,
    labels: true,
    priority: true,
    state: true,
    childWorkItemCount: false,
    subWorkItemCount: false,
    subItemCount: false,
    attachmentCount: false,
    attachment: false,
    link: false,
    dependencies: true,
    attach: false,
    createdOn: false,
    createdBy: false,
    updatedOn: false,
  },
  groupBy: 'state',
  subGroupBy: 'none',
  orderBy: 'manual',
  orderDirection: 'asc',
  showEmptyGroups: true,
  showChildWorkItems: true,
};


export const AVAILABLE_LABEL_COLORS = [
  { name: "green_subtle", color: "#baf3db" }, { name: "yellow_subtle", color: "#f8e6a0" },
  { name: "orange_subtle", color: "#fedec8" }, { name: "red_subtle", color: "#ffd5d2" },
  { name: "purple_subtle", color: "#dfd8fd" }, { name: "green", color: "#4bce97" },
  { name: "yellow", color: "#f5cd47" }, { name: "orange", color: "#fea362" },
  { name: "red", color: "#f87168" }, { name: "purple", color: "#9f8fef" },
  { name: "green_bold", color: "#1f845a" }, { name: "yellow_bold", color: "#946f00" },
  { name: "orange_bold", color: "#c25100" }, { name: "red_bold", color: "#c9372c" },
  { name: "purple_bold", color: "#6e5dc6" }, { name: "blue_subtle", color: "#cce0ff" },
  { name: "sky_subtle", color: "#c6edfb" }, { name: "lime_subtle", color: "#d3f1a7" },
  { name: "pink_subtle", color: "#fdd0ec" }, { name: "grey_subtle", color: "#dcdfe4" },
  { name: "blue", color: "#579dff" }, { name: "sky", color: "#60c6d2" },
  { name: "lime", color: "#94c748" }, { name: "pink", color: "#e774bb" },
  { name: "grey", color: "#8590a2" }, { name: "blue_bold", color: "#0c66e4" },
  { name: "sky_bold", color: "#1d7f8c" }, { name: "lime_bold", color: "#5b7f24" },
  { name: "pink_bold", color: "#ae4787" }, { name: "grey_bold", color: "#44546f" },
];
export const DEFAULT_LABEL_COLOR = "#4bce97";
