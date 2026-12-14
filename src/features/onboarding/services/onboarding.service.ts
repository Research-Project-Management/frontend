import { apiGet, apiPut } from '@/shared/lib/api';
import type {
  OnboardingPreferences,
  SaveOnboardingPayload,
} from '../types/onboarding.types';

export interface UserOnboardingSettingsEnvelope {
  settings?: {
    preferences?: {
      onboarding?: OnboardingPreferences;
      [key: string]: unknown;
    };
    [key: string]: unknown;
  };
}

export interface SaveOnboardingResponse {
  success: boolean;
  settings: {
    preferences?: {
      onboarding?: OnboardingPreferences;
      [key: string]: unknown;
    };
  };
}

export async function fetchUserOnboardingSettings(): Promise<UserOnboardingSettingsEnvelope> {
  return apiGet<UserOnboardingSettingsEnvelope>('/api/v1/users/settings');
}

export async function saveOnboardingSetup(
  payload: SaveOnboardingPayload,
): Promise<SaveOnboardingResponse> {
  const onboarding: OnboardingPreferences = {
    completed: true,
    completedAt: new Date().toISOString(),
    skipped: false,
    ...(payload.triggerTour ? { tourPending: true } : {}),
    ...(payload.role ? { role: payload.role } : {}),
    ...(payload.role === 'other' && payload.customRole?.trim()
      ? { customRole: payload.customRole.trim() }
      : {}),
    researchFields: payload.researchFields,
    citationStyle: payload.citationStyle,
    startingSubsystem: payload.startingSubsystem,
  };

  const trimmedInstitution = payload.institution?.trim();
  const settingsRequest = apiPut<SaveOnboardingResponse>('/api/v1/users/settings', {
    settings: {
      preferences: {
        onboarding,
      },
    },
  });

  if (trimmedInstitution) {
    const [settingsResult] = await Promise.all([
      settingsRequest,
      apiPut('/api/v1/users/profile', {
        institution: trimmedInstitution,
      }),
    ]);
    return settingsResult;
  }

  return settingsRequest;
}

export async function skipOnboardingSetup(): Promise<SaveOnboardingResponse> {
  const onboarding: OnboardingPreferences = {
    completed: true,
    completedAt: new Date().toISOString(),
    skipped: true,
    tourPending: true,
  };

  return apiPut<SaveOnboardingResponse>('/api/v1/users/settings', {
    settings: {
      preferences: {
        onboarding,
      },
    },
  });
}

export async function completeProductTourSetup(): Promise<SaveOnboardingResponse> {
  return apiPut<SaveOnboardingResponse>('/api/v1/users/settings', {
    settings: {
      preferences: {
        onboarding: {
          completed: true,
          tourPending: false,
          tourCompleted: true,
          tourCompletedAt: new Date().toISOString(),
        },
      },
    },
  });
}
