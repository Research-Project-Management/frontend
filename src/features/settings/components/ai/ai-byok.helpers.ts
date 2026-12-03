import type { AiByokProviderView } from '../../services/profile.service';

export interface ProviderPreset {
  id: string;
  label: string;
  baseUrl: string;
  placeholderKey: string;
  keyPrefix?: string;
  minKeyLength: number;
}

export const PROVIDER_PRESETS: Record<string, ProviderPreset> = {
  openai: {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    placeholderKey: 'sk-proj-...',
    keyPrefix: 'sk-',
    minKeyLength: 20,
  },
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    placeholderKey: 'AIza...',
    keyPrefix: 'AIza',
    minKeyLength: 20,
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    placeholderKey: 'sk-or-v1-...',
    keyPrefix: 'sk-or-',
    minKeyLength: 20,
  },
  groq: {
    id: 'groq',
    label: 'Groq Cloud',
    baseUrl: 'https://api.groq.com/openai/v1',
    placeholderKey: 'gsk_...',
    keyPrefix: 'gsk_',
    minKeyLength: 20,
  },
  deepseek: {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    placeholderKey: 'sk-...',
    keyPrefix: 'sk-',
    minKeyLength: 20,
  },
  custom: {
    id: 'custom',
    label: 'Custom endpoint',
    baseUrl: '',
    placeholderKey: 'sk-...',
    minKeyLength: 8,
  },
};

export const EMPTY_PROVIDERS: Record<string, AiByokProviderView> = {};

export function createProfileId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `key_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `key_${Date.now().toString(36)}`;
}

export function validateProfileDraft(params: {
  name: string;
  provider: string;
  model: string;
  baseUrl: string;
  apiKey: string;
  hasSavedKey: boolean;
}): string | null {
  const { name, provider, model, baseUrl, apiKey, hasSavedKey } = params;
  const preset = PROVIDER_PRESETS[provider] ?? PROVIDER_PRESETS.custom;

  if (!name) {
    return 'Enter a name for this API key.';
  }

  if (!hasSavedKey && !apiKey) {
    return 'Enter an API key.';
  }

  if (apiKey) {
    if (/\s/.test(apiKey)) {
      return 'API key must not contain spaces.';
    }
    if (preset.keyPrefix && !apiKey.startsWith(preset.keyPrefix)) {
      return `${preset.label} API keys must start with "${preset.keyPrefix}".`;
    }
    if (apiKey.length < preset.minKeyLength) {
      return `${preset.label} API key must be at least ${preset.minKeyLength} characters.`;
    }
  }

  if (provider === 'custom') {
    if (!baseUrl) {
      return 'Base URL is required for Custom endpoints.';
    }
    try {
      const parsed = new URL(baseUrl);
      if (parsed.protocol !== 'https:') {
        return 'Base URL must start with https://.';
      }
    } catch {
      return 'Base URL must be a valid https:// URL.';
    }
  }

  if (!model) {
    return 'Model is required.';
  }

  return null;
}
