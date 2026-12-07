/**
 * doc-mapper.ts
 *
 * Pure Data Mapper / Assembler for `RawPageFileRecord -> PageFile`.
 * Eliminates repeated normalization and fallback timestamp boilerplate.
 */

import type { PageFile } from '@/features/editor/domain/types/core.types';

export interface RawPageFileRecord {
  id: string;
  _id?: string;
  pageId?: string;
  spaceId?: string;
  title?: string;
  name?: string;
  path?: string;
  content?: string;
  rev?: number;
  version?: number;
  createdAt?: string;
  updatedAt?: string;
}

export const PageFileMapper = {
  toDomain(
    raw: Partial<RawPageFileRecord>,
    options: {
      defaultPageId: string;
      defaultTitle: string;
      includePath?: boolean;
      fallbackContent?: string;
    },
  ): PageFile {
    const now = new Date().toISOString();
    const resolvedTitle =
      raw.title ||
      raw.name ||
      (options.includePath ? undefined : raw.path?.replace(/^\//, '')) ||
      options.defaultTitle;
    const legacyIdKey = '_id' as const;
    const resolvedId = (raw.id || raw[legacyIdKey] || '').trim();
    if (!resolvedId) {
      throw new Error(
        `[PageFileMapper] Server record for "${resolvedTitle}" is missing required id/_id`,
      );
    }
    const base: PageFile = {
      id: resolvedId,
      pageId: raw.pageId || options.defaultPageId,
      title: resolvedTitle,
      content: raw.content ?? options.fallbackContent ?? '',
      createdAt: raw.createdAt || now,
      updatedAt: raw.updatedAt || now,
      ...(raw.spaceId ? { spaceId: raw.spaceId } : {}),
      ...(typeof raw.rev === 'number' ? { rev: raw.rev } : {}),
      ...(typeof raw.version === 'number' ? { version: raw.version } : {}),
    };
    if (options.includePath) {
      base.path = raw.path || raw.title || raw.name || options.defaultTitle;
    }
    return base;
  },

  toDomainList(
    files: RawPageFileRecord[] | undefined | null,
    options: {
      defaultPageId: string;
      defaultTitle: string;
      includePath?: boolean;
    },
  ): PageFile[] {
    if (!Array.isArray(files)) return [];
    return files.map((f) => PageFileMapper.toDomain(f, options));
  },
} as const;
