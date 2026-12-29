import { vi } from 'vitest';
import * as api from '@/shared/lib/api';
import {
  contractGet,
  contractPost,
  contractPut,
} from '@/shared/lib/contract-api';

describe('OpenAPI contract request seam', () => {
  it('forwards a typed POST to the centralized transport', async () => {
    const response = { accessToken: 'token', user: { id: 'user-1' } };
    const apiFetchSpy = vi.spyOn(api, 'apiFetch').mockResolvedValue(response);

    const result = await contractPost('/api/v1/auth/login', {
      email: 'user@example.com',
      password: 'password-123',
    });

    expect(apiFetchSpy).toHaveBeenCalledWith(
      '/api/v1/auth/login',
      'POST',
      { email: 'user@example.com', password: 'password-123' },
      undefined,
    );
    expect(result).toEqual(response);
  });

  it('keeps query/options at the same transport seam for GET', async () => {
    const apiFetchSpy = vi.spyOn(api, 'apiFetch').mockResolvedValue({ user: { id: 'user-1' } });

    await contractGet('/api/v1/users/me', {
      params: { include: 'preferences' },
      silent: true,
    });

    expect(apiFetchSpy).toHaveBeenCalledWith(
      '/api/v1/users/me',
      'GET',
      undefined,
      { params: { include: 'preferences' }, silent: true },
    );
  });

  it('supports typed mutation paths from the generated contract', async () => {
    const apiFetchSpy = vi.spyOn(api, 'apiFetch').mockResolvedValue({ message: 'updated' });

    await contractPut('/api/v1/users/change-password', {
      currentPassword: 'old-password',
      newPassword: 'new-password',
    });

    expect(apiFetchSpy).toHaveBeenCalledWith(
      '/api/v1/users/change-password',
      'PUT',
      { currentPassword: 'old-password', newPassword: 'new-password' },
      undefined,
    );
  });
});
