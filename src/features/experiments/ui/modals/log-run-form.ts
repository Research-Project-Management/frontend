import { z } from 'zod';

const keyValueEntrySchema = z.object({
  key: z.string(),
  value: z.string(),
});

export const logRunSchema = z.object({
  experimentId: z.string(),
  newGroupName: z.string(),
  domain: z.enum(['ai-ml', 'systems', 'networks', 'databases', 'security', 'software-eng']).optional(),
  sweepId: z.string(),
  protocolId: z.string(),
  name: z.string().trim().min(1, 'Run name is required.').max(255),
  status: z.enum(['running', 'completed', 'failed', 'cancelled']),
  device: z.string(),
  benchmarkName: z.string(),
  sourceRepository: z.string(),
  sourceBranch: z.string(),
  metrics: z.array(keyValueEntrySchema),
  params: z.array(keyValueEntrySchema),
});

export type LogRunFormValues = z.infer<typeof logRunSchema>;
