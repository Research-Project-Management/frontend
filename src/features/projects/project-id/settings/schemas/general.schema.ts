import { z } from 'zod';

export const projectStatusSchema = z.enum([
  'planning',
  'active',
  'in_review',
  'completed',
  'paused',
]);

export type ProjectStatusValue = z.infer<typeof projectStatusSchema>;

export const PROJECT_STATUS_OPTIONS: ReadonlyArray<{
  value: ProjectStatusValue;
  label: string;
  color: string;
}> = [
  { value: 'planning', label: 'Planning', color: 'var(--state-unstarted)' },
  { value: 'active', label: 'Active', color: 'var(--primary)' },
  { value: 'in_review', label: 'In Review', color: 'var(--warning)' },
  { value: 'completed', label: 'Completed', color: 'var(--success)' },
  { value: 'paused', label: 'Paused', color: 'var(--state-cancelled)' },
] as const;

export const projectGeneralSchema = z.object({
  name: z.string().min(1, 'Project name is required').trim(),
  identifier: z
    .string()
    .min(1, 'Project ID is required')
    .max(12, 'Project ID must be at most 12 characters')
    .regex(/^[A-Z0-9_-]+$/, 'Identifier must be uppercase letters, numbers, hyphens or underscores')
    .trim(),
  description: z.string(),
  institution: z.string().max(150, 'Institution cannot exceed 150 characters').optional(),
  researchField: z.string().optional(),
  status: projectStatusSchema,
  priority: z.enum(['none', 'low', 'medium', 'high', 'urgent']),
  startDate: z.string().nullable().optional(),
  targetDate: z.string().nullable().optional(),
  isPrivate: z.boolean().optional(),
  avatar: z.string().nullable().optional(),
  cover: z.string().nullable().optional(),
});

export type ProjectGeneralFormValues = z.infer<typeof projectGeneralSchema>;
