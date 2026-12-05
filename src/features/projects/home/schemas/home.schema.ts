import { z } from 'zod';

export const sectionIdSchema = z.enum(['quicklinks', 'stickies', 'recent']);
export type SectionId = z.infer<typeof sectionIdSchema>;

export const sectionConfigSchema = z.object({
  id: sectionIdSchema,
  visible: z.boolean(),
});
export type SectionConfig = z.infer<typeof sectionConfigSchema>;

export const quicklinkSchema = z.object({
  url: z
    .string()
    .url('Please enter a valid URL')
    .refine(
      (val) => {
        try {
          const parsed = new URL(val);
          return parsed.protocol === 'http:' || parsed.protocol === 'https:';
        } catch (_err) {
          return false;
        }
      },
      { message: 'Only http:// and https:// URLs are allowed' },
    ),
  title: z.string().optional(),
});
