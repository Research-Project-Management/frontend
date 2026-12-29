import { contractGet, contractPut } from '@/shared/lib/contract-api';
import type { Quicklink } from '../types/home.types';

export interface UserQuicklinksSettingsEnvelope {
  settings?: {
    preferences?: {
      quicklinks?: Record<string, Quicklink[]>;
      [key: string]: unknown;
    };
    [key: string]: unknown;
  };
}

export async function fetchQuicklinksFromSettings(
  spaceId: string = 'personal',
): Promise<Quicklink[] | undefined> {
  const res = await contractGet<'/api/v1/users/settings', UserQuicklinksSettingsEnvelope>(
    '/api/v1/users/settings',
  );
  const quicklinksMap = res?.settings?.preferences?.quicklinks;
  if (!quicklinksMap || typeof quicklinksMap !== 'object' || Array.isArray(quicklinksMap)) {
    return undefined;
  }
  const spaceLinks = quicklinksMap[spaceId];
  return Array.isArray(spaceLinks) ? spaceLinks : undefined;
}

export async function saveQuicklinksToSettings(
  spaceId: string,
  links: Quicklink[],
): Promise<Quicklink[]> {
  await contractPut('/api/v1/users/settings', {
    settings: {
      preferences: {
        quicklinks: {
          [spaceId]: links,
        },
      },
    },
  });
  return links;
}
