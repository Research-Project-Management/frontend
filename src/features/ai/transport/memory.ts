import { apiDelete, apiGet, apiPut } from '@/shared/lib/api';
import { normalizeSpaceId } from './flux';

export interface SpaceMemoryEntry {
  key: string;
  value: string;
  updatedAt?: string;
}

function spaceQuery(spaceId?: string | null): string {
  const clean = normalizeSpaceId(spaceId);
  return clean ? `?spaceId=${encodeURIComponent(clean)}` : '';
}

export async function listSpaceMemory(
  spaceId?: string | null,
): Promise<SpaceMemoryEntry[]> {
  const res = await apiGet<{
    space_id: string;
    entries: Array<{ key: string; value: string; updated_at?: string }>;
  }>(`/api/v1/ai/memory${spaceQuery(spaceId)}`);
  return (res.entries ?? []).map((e) => ({
    key: e.key,
    value: e.value,
    updatedAt: e.updated_at,
  }));
}

export async function upsertSpaceMemory(
  key: string,
  value: string,
  spaceId?: string | null,
): Promise<SpaceMemoryEntry> {
  const res = await apiPut<{ key: string; value: string; updated_at?: string }>(
    `/api/v1/ai/memory/${encodeURIComponent(key)}${spaceQuery(spaceId)}`,
    { value },
  );
  return {
    key: res.key,
    value: res.value,
    updatedAt: res.updated_at,
  };
}

export async function deleteSpaceMemory(
  key: string,
  spaceId?: string | null,
): Promise<{ deleted: boolean; key: string }> {
  return apiDelete<{ deleted: boolean; key: string }>(
    `/api/v1/ai/memory/keys/${encodeURIComponent(key)}${spaceQuery(spaceId)}`,
  );
}

export async function clearSpaceMemory(
  spaceId?: string | null,
): Promise<{ deletedCount: number }> {
  const res = await apiDelete<{ deleted_count: number }>(
    `/api/v1/ai/memory/keys${spaceQuery(spaceId)}`,
  );
  return { deletedCount: res.deleted_count ?? 0 };
}
