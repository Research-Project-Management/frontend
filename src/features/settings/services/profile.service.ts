import { apiDelete, apiGet, apiPost, apiPut } from "@/shared/lib/api";
import type { AuthUser } from '@/features/auth/types/auth.types';
import type { OnboardingPreferences } from '@/features/onboarding/types/onboarding.types';
import type { UpdateProfilePayload } from '../types/profile.types';

export interface AiByokProviderView {
  id: string;
  name: string;
  provider: string;
  model: string;
  baseUrl: string;
  hasApiKey: boolean;
  apiKeyHint: string;
}

export interface AiByokSettingsView {
  enabled: boolean;
  activeProvider?: string;
  providers?: Record<string, AiByokProviderView>;
  provider: string;
  model: string;
  baseUrl: string;
  hasApiKey: boolean;
  apiKeyHint: string;
}

export interface UserSettingsResponse {
  settings: {
    theme?: string;
    locale?: string;
    editorConfig?: {
      aiByok?: AiByokSettingsView;
      [key: string]: unknown;
    };
    preferences?: {
      onboarding?: OnboardingPreferences;
      [key: string]: unknown;
    };
  };
}

export interface UpdateAiByokPayload {
  enabled?: boolean;
  activeProvider?: string;
  id?: string;
  name?: string;
  provider?: string;
  model?: string;
  baseUrl?: string;
  apiKey?: string;
  clearApiKey?: boolean;
  setActive?: boolean;
}

export const updateProfile = async (
  data: UpdateProfilePayload,
): Promise<{ user: AuthUser }> => {
  return apiPut<{ user: AuthUser }>('/api/v1/users/profile', {
    name: data.name,
    avatar: data.avatar ?? null,
    ...(data.institution !== undefined ? { institution: data.institution } : {}),
  });
};

export const getUserSettings = async (): Promise<UserSettingsResponse> => {
  return apiGet<UserSettingsResponse>('/api/v1/users/settings');
};

export const updateAiByokSettings = async (
  payload: UpdateAiByokPayload,
): Promise<UserSettingsResponse> => {
  return apiPut<UserSettingsResponse>('/api/v1/users/settings', {
    settings: {
      editorConfig: {
        aiByok: payload,
      },
    },
  });
};

export interface TestAiByokResponse {
  ok: boolean;
  code?: string;
  message: string;
  latencyMs?: number;
}

export const testAiByokConnection = async (payload: {
  apiKey: string;
  baseUrl: string;
  model: string;
}): Promise<TestAiByokResponse> => {
  return apiPost<TestAiByokResponse>('/api/v1/ai/byok/test', payload);
};

export const updateUserPreferences = async (payload: {
  theme?: string;
  timezone?: string;
  preferences?: Record<string, unknown>;
}): Promise<UserSettingsResponse> => {
  return apiPut<UserSettingsResponse>('/api/v1/users/settings', {
    ...(payload.timezone !== undefined ? { timezone: payload.timezone } : {}),
    settings: {
      ...(payload.theme !== undefined ? { theme: payload.theme } : {}),
      ...(payload.preferences !== undefined ? { preferences: payload.preferences } : {}),
    },
  });
};

export const deactivateAccount = async (): Promise<void> => {
  await apiDelete('/api/v1/users/me');
};
