import { z } from 'zod';
import { updateProfileSchema } from './profile.schema';

export type UpdateProfileFormValues = z.infer<typeof updateProfileSchema>;

export interface UpdateProfilePayload {
  name: string;
  avatar?: string | null;
  institution?: string;
}

export interface TypeUser {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  createdAt: string;
  updatedAt: string;
}
