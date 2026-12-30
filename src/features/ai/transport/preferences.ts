import { STORAGE_KEYS, safeGetStorage, safeSetStorage } from '@/config/storage-keys';

export const AI_SELECTED_MODEL_KEY = STORAGE_KEYS.AI_SELECTED_MODEL;
const AI_UNAVAILABLE_MODELS_KEY = 'flux_ai_unavailable_models_v1';
const UNAVAILABLE_MODEL_TTL_MS = 5 * 60_000;
const modelSubscribers = new Set<() => void>();

type UnavailableModelRecord = { id: string; expiresAt: number };

function isUnavailableModelRecord(item: unknown): item is UnavailableModelRecord {
  if (!item || typeof item !== 'object') return false;
  const record = item as Record<string, unknown>;
  return typeof record.id === 'string' && typeof record.expiresAt === 'number';
}

function readUnavailableModels(): UnavailableModelRecord[] {
  const raw = safeGetStorage(AI_UNAVAILABLE_MODELS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return parsed.filter(
      (item): item is UnavailableModelRecord =>
        isUnavailableModelRecord(item) && item.expiresAt > now,
    );
  } catch (_parseError) {
    return [];
  }
}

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

export function getUnavailableModelIds(): readonly string[] {
  return readUnavailableModels().map((item) => item.id);
}

export function markModelUnavailable(modelId: string): void {
  const clean = modelId.trim();
  if (!clean || clean === 'auto') return;
  const records = readUnavailableModels().filter((item) => item.id !== clean);
  records.push({ id: clean, expiresAt: Date.now() + UNAVAILABLE_MODEL_TTL_MS });
  safeSetStorage(AI_UNAVAILABLE_MODELS_KEY, JSON.stringify(records));
  if (getStoredModelId() === clean) setStoredModelId('auto');
}

export function subscribeStoredModelId(listener: () => void): () => void {
  modelSubscribers.add(listener);
  return () => {
    modelSubscribers.delete(listener);
  };
}
