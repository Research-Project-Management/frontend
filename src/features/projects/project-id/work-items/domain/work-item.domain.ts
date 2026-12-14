import type { Item, Project } from '../types/item.types';

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function extractWorkItemFromResponse(res: unknown): Item | undefined {
  if (!isPlainRecord(res)) return undefined;
  const wrapped = res.workItem ?? res.item ?? res.subItem;
  if (isPlainRecord(wrapped) && typeof wrapped.id === 'string') {
    return wrapped as Item;
  }
  if (typeof res.id === 'string') {
    return res as Item;
  }
  return undefined;
}

export function extractProjectFromResponse<T = Project>(data: unknown): T | null {
  if (!isPlainRecord(data)) return null;
  if (isPlainRecord(data.project)) return data.project as T;
  if (isPlainRecord(data.data)) return data.data as T;
  if (typeof data.id === 'string') return data as T;
  return null;
}

export function extractProjectsListFromCache(allData: unknown): Project[] {
  if (Array.isArray(allData)) return allData as Project[];
  if (!isPlainRecord(allData)) return [];
  if (Array.isArray(allData.projects)) return allData.projects as Project[];
  if (isPlainRecord(allData.data) && Array.isArray(allData.data.projects)) {
    return allData.data.projects as Project[];
  }
  return [];
}

export function getFilterArrayValue(filters: object, key: PropertyKey): readonly unknown[] {
  const val = Reflect.get(filters, key);
  return Array.isArray(val) ? val : [];
}

export function toggleArrayFilterField<F extends object, K extends keyof F>(
  filters: F,
  key: K,
  item: unknown,
): { nextFilters: F; nextValues: unknown[] } {
  const current = Reflect.get(filters, key);
  const arr = Array.isArray(current) ? current : [];
  const nextValues = arr.includes(item) ? arr.filter((el) => el !== item) : [...arr, item];
  return {
    nextFilters: { ...filters, [key]: nextValues },
    nextValues,
  };
}

export function removeArrayFilterField<F extends object, K extends keyof F>(
  filters: F,
  key: K,
  item?: unknown,
): { nextFilters: F; nextValues: unknown[] } {
  if (item === undefined) {
    return {
      nextFilters: { ...filters, [key]: [] },
      nextValues: [],
    };
  }
  const current = Reflect.get(filters, key);
  const arr = Array.isArray(current) ? current : [];
  const nextValues = arr.filter((el) => el !== item);
  return {
    nextFilters: { ...filters, [key]: nextValues },
    nextValues,
  };
}
