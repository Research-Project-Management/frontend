/**
 * spelling.client.ts
 *
 * Pages Spelling & Project Dictionary Sub-API (Part of pagesService SDK).
 */

import { contractGetPath, contractPostPath, contractDeletePath } from '@/shared/lib/contract-api';
import { resolveSdkSpaceId } from './scope-port';

export interface CustomDictionaryResponse {
  words: string[];
  count: number;
  data?: { words?: string[]; count?: number };
}

export interface MisspelledWord {
  word: string;
  suggestions: string[];
}

export interface SpellingReport {
  language: string;
  totalWordsChecked: number;
  misspelledCount: number;
  errors: MisspelledWord[];
}

export interface CheckSpellingPayload {
  words: string[];
  language?: string;
}

export const spelling = {
  check: (
    projectId: string,
    payload: CheckSpellingPayload,
  ): Promise<SpellingReport> =>
    contractPostPath('/api/v1/spaces/{spaceId}/pages/spelling/check', { spaceId: resolveSdkSpaceId(projectId) } as never, payload as never) as Promise<SpellingReport>,

  listDictionary: async (projectId: string): Promise<string[]> => {
    const res = await contractGetPath('/api/v1/spaces/{spaceId}/pages/spelling/dictionary', { spaceId: resolveSdkSpaceId(projectId) } as never) as CustomDictionaryResponse;
    return res?.words || res?.data?.words || [];
  },

  learnWord: async (projectId: string, word: string): Promise<boolean> => {
    const res = await contractPostPath('/api/v1/spaces/{spaceId}/pages/spelling/dictionary', { spaceId: resolveSdkSpaceId(projectId) } as never, { word } as never) as { success: boolean; word: string };
    return res?.success ?? false;
  },

  unlearnWord: async (projectId: string, word: string): Promise<boolean> => {
    const res = await contractDeletePath('/api/v1/spaces/{spaceId}/pages/spelling/dictionary/{word}', { spaceId: resolveSdkSpaceId(projectId), word } as never) as { success: boolean; removed: boolean; word: string };
    return res?.success ?? false;
  },
};
