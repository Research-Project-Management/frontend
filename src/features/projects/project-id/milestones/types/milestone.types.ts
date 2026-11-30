import type { z } from 'zod';
import type {
  MilestoneDetailSchema,
  MilestoneFormSchema,
  MilestoneProgressSchema,
  MilestoneSchema,
  MilestoneStatusSchema,
  MilestoneWorkItemSummarySchema,
} from '../schemas/milestone.schema';

export type MilestoneStatus = z.infer<typeof MilestoneStatusSchema>;
export type MilestoneProgress = z.infer<typeof MilestoneProgressSchema>;
export type MilestoneWorkItemSummary = z.infer<typeof MilestoneWorkItemSummarySchema>;
export type Milestone = z.infer<typeof MilestoneSchema>;
export type MilestoneDetail = z.infer<typeof MilestoneDetailSchema>;
export type MilestoneFormValues = z.infer<typeof MilestoneFormSchema>;

export interface MilestoneListResponse {
  milestones: Milestone[];
  total: number;
}

export interface CreateMilestoneInput {
  name: string;
  description?: string;
  targetDate?: string | null;
  status?: MilestoneStatus;
  sequence?: number;
}

export interface UpdateMilestoneInput {
  name?: string;
  description?: string;
  targetDate?: string | null;
  status?: MilestoneStatus;
  sequence?: number;
}
