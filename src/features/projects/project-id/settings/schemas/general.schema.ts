import { z } from 'zod';
import { RESEARCH_DOMAIN_IDS } from '../../../../projects/shell/types/research.types';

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
  researchDomains: z.array(z.enum(RESEARCH_DOMAIN_IDS)),
  researchSubfields: z
    .array(
      z.object({
        scheme: z.enum(['acm', 'arxiv', 'custom']),
        code: z.string(),
        label: z.string(),
        domainId: z.enum(RESEARCH_DOMAIN_IDS).optional(),
      }),
    ),
  priority: z.enum(['none', 'low', 'medium', 'high', 'urgent']),
  startDate: z.string().nullable().optional(),
  targetDate: z.string().nullable().optional(),
  avatar: z.string().nullable().optional(),
  cover: z.string().nullable().optional(),
});

export type ProjectGeneralFormValues = z.infer<typeof projectGeneralSchema>;
