import { z } from "zod";

// ── 1. Zod Domain Schemas ────────────────────────────────────────────────────

export const prioritySchema = z.enum([
  "urgent",
  "high",
  "medium",
  "low",
  "none",
]);

// Relations
export const relationTypeSchema = z.enum([
  "blocks",
  "blocked_by",
  "relates_to",
  "duplicate_of",
  "duplicated_by",
  "starts_before",
  "starts_after",
  "finishes_before",
  "finishes_after",
  "start_to_finish",
  "finish_to_start",
  "start_to_start",
  "finish_to_finish",
  "implements",
]);

export const addRelationDtoSchema = z.object({
  targetWorkItemId: z.string().min(1, "Target work item ID is required"),
  type: relationTypeSchema,
});
export type AddRelationDtoInput = z.infer<typeof addRelationDtoSchema>;

export const relationSchema = z.object({
  id: z.string(),
  type: relationTypeSchema,
  targetId: z.string().optional(),
  targetWorkItemId: z.string().optional(),
  targetTitle: z.string().optional(),
  targetIdentifier: z.string().optional(),
  targetColumnId: z.string().optional(),
  targetWorkItem: z
    .object({
      id: z.string().optional(),
      title: z.string().optional(),
      identifier: z.string().optional(),
      columnId: z.string().optional(),
    })
    .nullable()
    .optional(),
});

// State Groups
export const stateGroupSchema = z.enum([
  "backlog",
  "unstarted",
  "started",
  "completed",
  "cancelled",
]);

// Minimal Entities
export const userMinimalSchema = z.object({
  id: z.string(),
  name: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  avatar: z.string().nullable().optional(),
});

export const parentItemMinimalSchema = z.object({
  id: z.string(),
  title: z.string(),
  identifier: z.string().nullable().optional(),
});

export const subItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  identifier: z.string().nullable().optional(),
  columnId: z.string().default("backlog"),
  completed: z.boolean().default(false),
  stateGroup: stateGroupSchema.optional(),
  state: z
    .object({
      id: z.string(),
      name: z.string(),
      group: stateGroupSchema.optional(),
      color: z.string().optional(),
    })
    .nullable()
    .optional(),
  rank: z.number().default(0),
  assigneeId: z.string().nullable().optional(),
  assignee: userMinimalSchema.nullable().optional(),
  dueDate: z.string().nullable().optional(),
});

// Attach Center Schemas (Pages, Papers, Files, Links)
export const attachPageSchema = z.object({
  id: z.string(),
  title: z.string(),
  slug: z.string().nullable().optional(),
  addedAt: z.string().optional(),
});

export const attachPaperSchema = z.object({
  id: z.string(),
  title: z.string(),
  doi: z.string().nullable().optional(),
  citationKey: z.string().nullable().optional(),
  addedAt: z.string().optional(),
});

export const attachFileSchema = z.object({
  id: z.string(),
  name: z.string(),
  url: z.string(),
  size: z.union([z.number(), z.string()]).nullable().optional(),
  type: z.string().nullable().optional(),
  createdAt: z.string().optional(),
  uploadedAt: z.string().optional(),
});

export const attachLinkSchema = z.object({
  title: z.string(),
  url: z.string(),
  addedAt: z.string().optional(),
});

export const attachmentsSchema = z.object({
  pages: z.array(attachPageSchema).optional(),
  papers: z.array(attachPaperSchema).optional(),
  files: z.array(attachFileSchema).optional(),
  links: z.array(attachLinkSchema).optional(),
});
export const itemAttachmentsSchema = attachmentsSchema;
export const workItemAttachmentsSchema = attachmentsSchema;

export const attachmentSchema = attachFileSchema;
export const workItemAttachmentSchema = attachmentSchema;

export const attachPageInputSchema = z.object({
  pageId: z.string().min(1, "Page ID is required"),
  title: z.string().optional(),
});

export const attachPaperInputSchema = z.object({
  paperId: z.string().min(1, "Paper ID is required"),
  title: z.string().optional(),
  doi: z.string().optional(),
  citationKey: z.string().optional(),
});

export const attachFileInputSchema = z.object({
  name: z.string().min(1, "File name is required"),
  url: z.string().url("Must be a valid URL"),
  size: z.union([z.number(), z.string()]).optional(),
  type: z.string().optional(),
});

export const attachLinkInputSchema = z.object({
  title: z.string().min(1, "Title is required"),
  url: z.string().url("Must be a valid URL"),
});

// Create / Update / Reorder / Bulk DTO Schemas
export const createItemSchema = z.object({
  title: z.string().trim().min(1, "WorkItem title is required"),
  content: z.string().optional(),
  description: z.string().optional(),
  columnId: z.string().optional(),
  projectId: z.string().optional(),
  assignee: z.union([z.string(), userMinimalSchema]).nullable().optional(),
  assigneeId: z.string().nullable().optional(),
  assigneeIds: z.array(z.string()).optional(),
  startDate: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  priority: prioritySchema.optional(),
  rank: z.number().optional(),
  parentId: z.string().nullable().optional(),
  parentWorkItemId: z.string().nullable().optional(),
  milestoneId: z.string().nullable().optional(),
  parentItemId: z.string().nullable().optional(),
  labels: z
    .array(
      z.union([
        z.string(),
        z
          .object({
            id: z.string(),
            name: z.string().optional(),
            color: z.string().optional(),
          })
          .passthrough(),
      ]),
    )
    .optional(),
  labelIds: z.array(z.string()).optional(),
  timeSpent: z.number().nullable().optional(),
  completed: z.boolean().optional(),
  attachments: z.union([attachmentsSchema, z.array(z.unknown())]).nullable().optional(),
  relations: z.array(relationSchema).optional(),
  experimentRuns: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
      }),
    )
    .optional(),
});


export const updateItemSchema = createItemSchema.partial();
export const itemMutationInputSchema = updateItemSchema;

export const queryWorkItemDtoSchema = z.object({
  search: z.string().optional(),
  workItems: z.union([z.string(), z.array(z.string())]).optional(),
  ids: z.union([z.string(), z.array(z.string())]).optional(),
  priority: z.union([prioritySchema, z.string(), z.array(z.string())]).optional(),
  columnId: z.union([z.string(), z.array(z.string())]).optional(),
  state: z.union([z.string(), z.array(z.string())]).optional(),
  stateGroup: z.union([z.string(), z.array(z.string())]).optional(),
  assigneeId: z.union([z.string(), z.array(z.string())]).optional(),
  assignees: z.union([z.string(), z.array(z.string())]).optional(),
  mentions: z.union([z.string(), z.array(z.string())]).optional(),
  labels: z.union([z.string(), z.array(z.string())]).optional(),
  attach: z.union([z.string(), z.array(z.string())]).optional(),
  createdById: z.union([z.string(), z.array(z.string())]).optional(),
  authorId: z.union([z.string(), z.array(z.string())]).optional(),
  parentWorkItemId: z.string().nullable().optional(),
  parent: z.string().nullable().optional(),
  dueDate: z.union([z.string(), z.array(z.string())]).optional(),
  startDate: z.union([z.string(), z.array(z.string())]).optional(),
  createdAt: z.union([z.string(), z.array(z.string())]).optional(),
  updatedAt: z.union([z.string(), z.array(z.string())]).optional(),
  completed: z.boolean().optional(),
  archived: z.boolean().optional(),
  orderBy: z.string().optional(),
  orderDirection: z.enum(["asc", "desc"]).optional(),
  page: z.number().int().min(1).optional().default(1),
  limit: z.number().int().min(1).max(200).optional().default(50),
  sort: z.string().optional(),
  order: z.enum(["asc", "desc"]).optional().default("asc"),
});
export type QueryWorkItemDtoInput = z.infer<typeof queryWorkItemDtoSchema>;

export const reorderItemSchema = z.object({
  id: z.string().optional(),
  itemId: z.string().optional(),
  workItemId: z.string().optional(),
  columnId: z.string().optional(),
  rank: z.number(),
  projectId: z.string().optional(),
});


export const bulkUpdateItemSchema = z.object({
  ids: z.array(z.string()).optional(),
  itemIds: z.array(z.string()).optional(),
  workItemIds: z.array(z.string()).optional(),
  data: updateItemSchema.extend({
    addLabel: z.string().optional(),
    removeLabel: z.string().optional(),
    clearLabels: z.boolean().optional(),
  }),
  projectId: z.string().optional(),
});


export const bulkDeleteItemSchema = z.object({
  ids: z.array(z.string()).optional(),
  itemIds: z.array(z.string()).optional(),
  workItemIds: z.array(z.string()).optional(),
  projectId: z.string().optional(),
});


export const duplicateWorkItemDtoSchema = z.object({
  destinationProjectId: z.string().optional(),
  projectId: z.string().optional(),
});
export type DuplicateWorkItemDtoInput = z.infer<typeof duplicateWorkItemDtoSchema>;

export const createSubItemSchema = z.object({
  title: z.string().trim().min(1, "Title is required"),
  columnId: z.string().optional(),
  assigneeId: z.string().optional(),
  dueDate: z.string().optional(),
  priority: prioritySchema.optional(),
});

// Main Item Schema
export const itemSchema = z.object({
  id: z.string(),
  identifier: z.string().nullable().optional(),
  sequenceNumber: z.number().nullable().optional(),
  title: z.string().min(1, "Title is required"),
  content: z.string().default(""),
  description: z.string().default(""),
  columnId: z.string(),
  priority: prioritySchema.default("none"),
  relations: z.array(relationSchema).default([]),
  startDate: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  labels: z
    .array(
      z.union([
        z.string(),
        z.object({
          id: z.string(),
          name: z.string().optional(),
          color: z.string().optional(),
        }).passthrough(),
      ]),
    )
    .default([]),
  attachments: attachmentsSchema.default({
    pages: [],
    papers: [],
    files: [],
    links: [],
  }),
  completed: z.boolean().default(false),
  stateGroup: stateGroupSchema.optional(),
  state: z
    .object({
      id: z.string(),
      name: z.string(),
      group: stateGroupSchema,
      color: z.string().optional(),
    })
    .nullable()
    .optional(),
  progressPercentage: z.number().optional(),
  rank: z.number().default(0),
  timeSpent: z.number().nullable().optional(),
  projectId: z.string(),
  stateId: z.string().optional(),
  authorId: z.string().optional(),
  createdById: z.string().optional(),
  author: userMinimalSchema.nullable().optional(),
  createdBy: userMinimalSchema.nullable().optional(),
  assigneeId: z.string().nullable().optional(),
  assignee: userMinimalSchema.nullable().optional(),
  assigneeIds: z.array(z.string()).default([]),
  assignees: z.array(userMinimalSchema).default([]),
  parentId: z.string().nullable().optional(),
  parentItemId: z.string().nullable().optional(),
  milestoneId: z.string().nullable().optional(),
  parentWorkItemId: z.string().nullable().optional(),
  parentItem: parentItemMinimalSchema.nullable().optional(),
  parentWorkItem: parentItemMinimalSchema.nullable().optional(),
  subItems: z.array(subItemSchema).default([]),
  childWorkItems: z.array(subItemSchema).default([]),
  subItemCount: z.number().optional(),
  childWorkItemCount: z.number().optional(),
  subItemCompletedCount: z.number().optional(),
  childWorkItemCompletedCount: z.number().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

// State Schema
export const stateSchema = z.object({
  id: z.string(),
  name: z.string(),
  title: z.string().optional(),
  slug: z.string().optional(),
  color: z.string(),
  accentColor: z.string().optional(),
  icon: z.string().optional(),
  group: stateGroupSchema,
  sequence: z.number().default(0),
  isDefault: z.boolean().default(false),
  description: z.string().nullable().optional(),
});

// Filters Schema
export const filtersSchema = z.object({
  search: z.string().default(""),
  state: z.array(z.string()).default([]),
  state_group: z.array(z.string()).default([]),
  priority: z.array(prioritySchema).default([]),
  assignees: z.array(z.string()).default([]),
  mentions: z.array(z.string()).default([]),
  created_by: z.array(z.string()).default([]),
  labels: z.array(z.string()).default([]),
  attach: z.array(z.string()).default([]),
  items: z.array(z.string()).default([]),
  work_items: z.array(z.string()).default([]),
  parent: z.array(z.string()).default([]),
  due_date: z.array(z.string()).default([]),
  start_date: z.array(z.string()).default([]),
  created_at: z.array(z.string()).default([]),
  updated_at: z.array(z.string()).default([]),
  columnId: z.union([z.string(), z.array(z.string())]).optional(),
  assigneeId: z.union([z.string(), z.array(z.string())]).optional(),
  dueDateRange: z
    .object({
      from: z.string().optional(),
      to: z.string().optional(),
    })
    .optional(),
  hasAttachment: z.boolean().optional(),
});

