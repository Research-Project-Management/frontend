import { STORAGE_KEYS, safeGetStorage, safeSetStorage } from '@/config/storage-keys';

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
