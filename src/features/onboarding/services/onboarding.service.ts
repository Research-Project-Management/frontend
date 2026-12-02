import { apiPut } from '@/shared/lib/api';
import type {
  OnboardingPreferences,
  SaveOnboardingPayload,
} from '../types/onboarding.types';

export interface SaveOnboardingResponse {
  success: boolean;
  settings: {
    preferences?: {
      onboarding?: OnboardingPreferences;
      [key: string]: unknown;
    };
  };
}

export async function saveOnboardingSetup(
  payload: SaveOnboardingPayload,
): Promise<SaveOnboardingResponse> {
  const onboarding: OnboardingPreferences = {
    completed: true,
    completedAt: new Date().toISOString(),
    skipped: false,
    ...(payload.role ? { role: payload.role } : {}),
    ...(payload.role === 'other' && payload.customRole?.trim()
      ? { customRole: payload.customRole.trim() }
      : {}),
    researchFields: payload.researchFields,
    customTopics: payload.customTopics,
    citationStyle: payload.citationStyle,
    startingSubsystem: payload.startingSubsystem,
  };

  const trimmedInstitution = payload.institution?.trim();
  const requests: Promise<unknown>[] = [
    apiPut<SaveOnboardingResponse>('/api/users/settings', {
      settings: {
        preferences: {
          onboarding,
        },
      },
    }),
  ];

  if (trimmedInstitution) {
    requests.push(
      apiPut('/api/users/profile', {
        institution: trimmedInstitution,
      }),
    );
  }

  const [settingsResult] = await Promise.all(requests);
  return settingsResult as SaveOnboardingResponse;
}

export async function skipOnboardingSetup(): Promise<SaveOnboardingResponse> {
  const onboarding: OnboardingPreferences = {
    completed: true,
    completedAt: new Date().toISOString(),
    skipped: true,
  };

  return apiPut<SaveOnboardingResponse>('/api/users/settings', {
    settings: {
      preferences: {
        onboarding,
      },
    },
  });
}
