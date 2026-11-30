import { z } from 'zod';

export const MilestoneStatusSchema = z.enum(['active', 'completed', 'cancelled']);

export const MilestoneProgressSchema = z.object({
  totalItems: z.number().int().nonnegative(),
  completedItems: z.number().int().nonnegative(),
  completionPercentage: z.number().min(0).max(100),
});

export const MilestoneWorkItemSummarySchema = z.object({
  id: z.string(),
  identifier: z.string().nullable(),
  title: z.string(),
  completed: z.boolean(),
  priority: z.string(),
  dueDate: z.string().nullable(),
  state: z.object({
    id: z.string(),
    name: z.string(),
    color: z.string(),
    group: z.string(),
  }),
});

export const MilestoneSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  name: z.string(),
  description: z.string().nullable().optional(),
  targetDate: z.string().nullable().optional(),
  status: MilestoneStatusSchema,
  sequence: z.number().int(),
  createdById: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  progress: MilestoneProgressSchema,
});

export const MilestoneDetailSchema = MilestoneSchema.extend({
  workItems: z.array(MilestoneWorkItemSummarySchema),
});

export const MilestoneFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Milestone name is required')
    .max(150, 'Milestone name cannot exceed 150 characters'),
  description: z.string().optional(),
  targetDate: z.string().nullable().optional(),
  status: MilestoneStatusSchema.optional(),
});
