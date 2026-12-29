import { contractPutPath } from '@/shared/lib/contract-api';
import type { ChangePasswordPayload } from '../types/security.types';

export const changePassword = async (data: ChangePasswordPayload): Promise<{ message: string }> => {
  return contractPutPath<'/api/v1/users/change-password', { message: string }>(
    '/api/v1/users/change-password',
    {},
    {
    currentPassword: data.currentPassword,
    newPassword: data.newPassword,
    },
  );
};
