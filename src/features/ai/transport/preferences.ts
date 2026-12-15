import { STORAGE_KEYS, safeGetStorage, safeSetStorage } from '@/config/storage-keys';
import type { AutonomyLevel } from '../types/context';

export const AI_SELECTED_MODEL_KEY = STORAGE_KEYS.AI_SELECTED_MODEL;
const modelSubscribers = new Set<() => void>();

export function getStoredModelId(): string {
  return safeGetStorage(AI_SELECTED_MODEL_KEY)?.trim() || 'auto';
}

export function setStoredModelId(modelId: string): void {
  const clean = modelId.trim() || 'auto';
  safeSetStorage(AI_SELECTED_MODEL_KEY, clean);
  for (const listener of modelSubscribers) {
    listener();
  }
}

export function subscribeStoredModelId(listener: () => void): () => void {
  modelSubscribers.add(listener);
  return () => {
    modelSubscribers.delete(listener);
  };
}

const autonomySubscribers = new Set<() => void>();

export function getStoredAutonomyLevel(): AutonomyLevel {
  const raw = safeGetStorage(STORAGE_KEYS.AI_AUTONOMY_LEVEL)?.trim();
  if (raw === 'supervised' || raw === 'balanced' || raw === 'autonomous') {
    return raw;
  }
  return 'balanced';
}

export function setStoredAutonomyLevel(level: AutonomyLevel): void {
  safeSetStorage(STORAGE_KEYS.AI_AUTONOMY_LEVEL, level);
  for (const listener of autonomySubscribers) {
    listener();
  }
}

export function subscribeStoredAutonomyLevel(listener: () => void): () => void {
  autonomySubscribers.add(listener);
  return () => {
    autonomySubscribers.delete(listener);
  };
}

const presetSubscribers = new Set<() => void>();

export function getStoredPresetId(): string | null {
  const raw = safeGetStorage(STORAGE_KEYS.AI_PRESET_ID)?.trim();
  return raw ? raw : null;
}

export function setStoredPresetId(presetId: string | null): void {
  safeSetStorage(STORAGE_KEYS.AI_PRESET_ID, presetId?.trim() ?? '');
  for (const listener of presetSubscribers) {
    listener();
  }
}

export function subscribeStoredPresetId(listener: () => void): () => void {
  presetSubscribers.add(listener);
  return () => {
    presetSubscribers.delete(listener);
  };
}
