import type { z } from "zod";
import type { DisplayOptions } from "./constants";
import type {
  prioritySchema, relationTypeSchema, relationSchema, attachmentSchema,
  attachPageSchema, attachPaperSchema, attachFileSchema, attachLinkSchema,
  attachmentsSchema, userMinimalSchema, parentItemMinimalSchema, subItemSchema,
  itemSchema, createItemSchema, updateItemSchema, itemMutationInputSchema,
  reorderItemSchema, bulkUpdateItemSchema, bulkDeleteItemSchema, createSubItemSchema,
  attachPageInputSchema, attachPaperInputSchema, attachFileInputSchema, attachLinkInputSchema,
  stateSchema, stateGroupSchema, filtersSchema,
} from "./schema.types";

// ── 1. Branded Identifier Types (Matt Pocock Pattern) ─────────────────────────

declare const __brand: unique symbol;
export type Brand<B> = { readonly [__brand]: B };

export type ItemId = string & Brand<'ItemId'>;
export type ColumnId = string & Brand<'ColumnId'>;
export type ProjectId = string & Brand<'ProjectId'>;

// ── 2. Domain Types Inferred from Zod Schemas ───────────────────────────────

export type Priority = z.infer<typeof prioritySchema>;

export type RelationType = z.infer<typeof relationTypeSchema>;

export type Relation = z.infer<typeof relationSchema>;

export type Attachment = z.infer<typeof attachmentSchema>;

export type AttachPageItem = z.infer<typeof attachPageSchema>;
export type AttachPaperItem = z.infer<typeof attachPaperSchema>;
export type AttachFileItem = z.infer<typeof attachFileSchema>;
export type AttachLinkItem = z.infer<typeof attachLinkSchema>;
export type Attachments = z.infer<typeof attachmentsSchema>;

export type UserMinimal = z.infer<typeof userMinimalSchema>;
export type ParentItemMinimal = z.infer<typeof parentItemMinimalSchema>;

export type SubItem = z.infer<typeof subItemSchema>;

export type Item = z.infer<typeof itemSchema>;

export type CreateItemInput = z.infer<typeof createItemSchema>;

export type UpdateItemInput = z.infer<typeof updateItemSchema>;

export type ItemMutationInput = z.infer<typeof itemMutationInputSchema>;

export type ReorderItemInput = z.infer<typeof reorderItemSchema>;

export type BulkUpdateItemInput = z.infer<typeof bulkUpdateItemSchema>;

export type BulkDeleteItemInput = z.infer<typeof bulkDeleteItemSchema>;

export type CreateSubItemInput = z.infer<typeof createSubItemSchema>;

export type AttachPageInput = z.infer<typeof attachPageInputSchema>;
export type AttachPaperInput = z.infer<typeof attachPaperInputSchema>;
export type AttachFileInput = z.infer<typeof attachFileInputSchema>;
export type AttachLinkInput = z.infer<typeof attachLinkInputSchema>;

export type State = z.infer<typeof stateSchema>;
export type Column = State;

export type StateGroup = z.infer<typeof stateGroupSchema>;

export interface SubItemMinimalData {
  id: string;
  title: string;
  identifier?: string | null;
  columnId: string;
  completed: boolean;
  rank?: number;
  assigneeId?: string | null;
  assignee?: { id?: string; name?: string; avatar?: string } | null;
  dueDate?: string | null;
}

export type Filters = z.infer<typeof filtersSchema>;

// ── 3. Domain Entities ───────────────────────────────────────────────────────

export type ProjectMember = {
  id?: string;
  userId?: string;
  role?: string;
  name?: string;
  avatar?: string;
  user?: {
    id?: string;
    name?: string;
    avatar?: string;
  };
};

export type Project = {
  id: string;
  identifier?: string;
  name: string;
  description?: string;
  avatar?: string | null;
  color?: string | null;
  status?: string;
  members?: ProjectMember[];
  emoji?: string | null;
  icon?: string | null;
  [key: string]: unknown;
};

export type ActivityLog = {
  id: string;
  itemId?: string;
  workItemId?: string;
  action?: string;
  message?: string;
  type?: string;
  user?: {
    id?: string;
    name?: string;
    avatar?: string;
  } | null;
  author?: {
    id?: string;
    name?: string;
    avatar?: string;
  } | string | null;
  authorInitials?: string;
  avatarUrl?: string | null;
  content?: string;
  timestamp?: string;
  createdAt?: number | string;
  kind?: "comment" | "system" | "activity";
  reactions?: Record<string, string[]> | Array<{ emoji?: string } | string> | null;
  reactionEmoji?: string;
  metadata?: Record<string, unknown>;
  permissions?: {
    canEdit: boolean;
    canDelete: boolean;
  };
};

export type ProjectItemsData = {
  items?: Item[];
  workItems?: Item[];
  columns?: Column[];
  states?: Column[];
  projectName?: string;
  total?: number;
};

export interface ItemHandlers {
  onEditItem: (card: Item) => void;
  onDeleteItem: (card: Item) => void;
  onDuplicateItem: (card: Item) => void;
  onJoinItem: (card: Item) => void;
  onLeaveItem: (card: Item) => void;
  onMoveItem: (workItemId: string, newColumnId: string, laneData?: { subGroupBy?: string; laneId?: string }) => void;
  onUpdateItem?: ((item: { id: string } & Partial<Item>) => void) | ((id: string, data: Partial<Item>) => void);
}

export interface BaseViewProps {
  columns?: Column[];
  displayOptions?: DisplayOptions;
  currentUserId?: string | null;
  currentUserAvatar?: string;
  isReadOnly?: boolean;
  members?: ProjectMember[];
  selectedIds?: string[];
  onToggleSelect?: (id: string) => void;
  onSelectAll?: (ids: string[]) => void;
}

// ── 4. UI Modes & States ─────────────────────────────────────────────────────

export type ViewMode = "board" | "list" | "calendar" | "table" | "timeline" | "split";
export type ItemDetailDisplayMode = "side-peek" | "center" | "fullscreen";


export type ModalState =
  | { type: 'idle'; mode?: 'idle' }
  | { type: 'create'; mode?: 'create'; initialData?: Partial<Item>; columnId?: string; title?: string }
  | { type: 'detail'; mode?: 'edit' | 'detail'; item: Item }
  | { type: 'delete'; mode?: 'delete'; item: Item };

// ── 5. Standard Domain Configurations ────────────────────────────────────────

