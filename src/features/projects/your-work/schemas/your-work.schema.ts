import { z } from 'zod';

export const yourWorkRecentItemSchema = z.object({
  id: z.string(),
  type: z.string(),
  entityType: z.string().optional(),
  entityId: z.string().optional(),
  spaceId: z.string().nullable().optional(),
  title: z.string(),
  project: z.object({
    id: z.string().optional(),
    spaceId: z.string().optional(),
    name: z.string().optional(),
    identifier: z.string().nullable().optional(),
  }).nullable().optional(),
  updatedAt: z.string(),
});

export const yourWorkChildItemSchema = z.object({
  id: z.string().optional(),
  title: z.string().optional(),
  completed: z.boolean().optional(),
  columnId: z.string().optional(),
  rank: z.union([z.number(), z.string()]).optional(),
});

export const yourWorkUserRefSchema = z.object({
  id: z.string().optional(),
  name: z.string().optional(),
  email: z.string().optional(),
  avatar: z.string().nullable().optional(),
});

export const yourWorkItemSchema = z.object({
  id: z.string().optional(),
  identifier: z.string().optional(),
  title: z.string(),
  columnId: z.string().optional().default('todo'),
  stateGroup: z.string().nullable().optional(),
  state: z
    .object({
      id: z.string().optional(),
      name: z.string().optional(),
      group: z.string().optional(),
      color: z.string().optional(),
    })
    .nullable()
    .optional(),
  priority: z.enum(['urgent', 'high', 'medium', 'low', 'none']).optional().default('none'),
  dueDate: z.string().nullable().optional(),
  assigneeId: z.string().nullable().optional(),
  assignee: z.union([z.string(), yourWorkUserRefSchema]).nullable().optional(),
  authorId: z.string().nullable().optional(),
  author: z.union([z.string(), yourWorkUserRefSchema]).nullable().optional(),
  description: z.string().nullable().optional(),
  sequenceNumber: z.number().nullable().optional(),
  labels: z
    .array(
      z.union([
        z.string(),
        z
          .object({
            id: z.string().optional(),
            name: z.string().optional(),
            color: z.string().optional(),
          })
          .passthrough(),
      ]),
    )
    .optional()
    .default([]),
  spaceId: z.string().nullable().optional(),
  project: z.object({
    id: z.string().optional(),
    spaceId: z.string().optional(),
    name: z.string().optional(),
    identifier: z.string().nullable().optional(),
    avatar: z.string().nullable().optional(),
  }).nullable().optional(),
  comments: z.array(z.object({ id: z.string() })).optional().default([]),
  commentCount: z.number().optional().default(0),
  childWorkItems: z.array(yourWorkChildItemSchema).optional().default([]),
  childWorkItemCount: z.number().optional(),
  childWorkItemCompletedCount: z.number().optional(),
  completed: z.boolean().optional().default(false),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

export type YourWorkItem = z.infer<typeof yourWorkItemSchema>;
export type YourWorkChildItem = z.infer<typeof yourWorkChildItemSchema>;



export const yourWorkActivityEventSchema = z.object({
  id: z.string().optional(),
  type: z.string(),
  actorName: z.string().optional(),
  actionVerb: z.string().optional(),
  targetIdentifier: z.string().nullable().optional(),
  targetTitle: z.string().nullable().optional(),
  content: z.string().optional(),
  time: z.string().optional(),
  itemId: z.string().optional(),
  project: z
    .union([
      z.string(),
      z.object({
        id: z.string().optional(),
        spaceId: z.string().optional(),
        name: z.string().optional(),
      }),
    ])
    .optional(),
  user: z
    .object({
      name: z.string().optional(),
      avatar: z.string().nullable().optional(),
    })
    .optional(),
  actor: z
    .object({
      name: z.string().optional(),
    })
    .optional(),
  verb: z.string().optional(),
});

export const spaceWorkloadBreakdownSchema = z.object({
  spaceId: z.string(),
  spaceName: z.string(),
  spaceIdentifier: z.string().nullable().optional(),
  spaceAvatar: z.string().nullable().optional(),
  assignedCount: z.number(),
  createdCount: z.number(),
  totalCount: z.number(),
  stateGroupBreakdown: z.record(z.string(), z.number()),
  completionRate: z.number(),
});

export const userProfileDataSchema = z.object({
  id: z.string(),
  name: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  avatar: z.string().nullable().optional(),
  createdAt: z.string().optional(),
});

export const yourWorkSummaryResponseSchema = z.object({
  spaceId: z.string().optional(),
  userId: z.string().optional(),
  assigned: z.array(yourWorkItemSchema).optional().default([]),
  created: z.array(yourWorkItemSchema).optional().default([]),
  dueSoon: z.array(yourWorkItemSchema).optional().default([]),
  overdue: z.array(yourWorkItemSchema).optional().default([]),
  activity: z.array(yourWorkActivityEventSchema).optional().default([]),
  recent: z.array(yourWorkRecentItemSchema).optional().default([]),
  stateGroupBreakdown: z.record(z.string(), z.number()).optional(),
  priorityBreakdown: z.record(z.string(), z.number()).optional(),
  spaceBreakdown: z.array(spaceWorkloadBreakdownSchema).optional().default([]),
  userData: userProfileDataSchema.optional(),
  isEmpty: z.boolean().optional(),
  success: z.boolean().optional(),
});

export type YourWorkRecentItem = z.infer<typeof yourWorkRecentItemSchema>;
export type YourWorkActivityEvent = z.infer<typeof yourWorkActivityEventSchema>;
export type SpaceWorkloadBreakdown = z.infer<typeof spaceWorkloadBreakdownSchema>;
export type UserProfileData = z.infer<typeof userProfileDataSchema>;
export type YourWorkSummaryResponse = z.infer<typeof yourWorkSummaryResponseSchema>;
