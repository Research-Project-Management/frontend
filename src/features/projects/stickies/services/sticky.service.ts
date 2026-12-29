import {
  contractDeletePath,
  contractGet,
  contractGetPath,
  contractPatchPath,
  contractPost,
  contractPut,
} from '@/shared/lib/contract-api';
import type { ApiSchema } from '@/shared/lib/typed-api';
import { STICKY_COLOR_MAP, type Sticky, type StickyColor } from "@/features/projects/stickies/types/sticky.types";

export const normalizeSticky = (s: Partial<Sticky> | null | undefined): Sticky => {
  const isValidColor = s?.color && s.color in STICKY_COLOR_MAP;
  const color: StickyColor = isValidColor ? (s!.color as StickyColor) : 'yellow-1';

  if (!s) {
    return {
      id: '',
      content: '',
      color: 'yellow-1',
      title: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as Sticky;
  }
  return {
    ...s,
    id: s.id || '',
    content: s.content || '',
    color,
  } as Sticky;
};

type ContractSticky = ApiSchema<'StickyResponseDto'>;

const toStickyInput = (sticky: ContractSticky): Partial<Sticky> => ({
  id: sticky.id,
  content: sticky.content,
  color: sticky.color,
  title: sticky.title,
  position: sticky.position,
  order: sticky.order,
  userId: sticky.userId,
});

export const getStickies = async (): Promise<Sticky[]> => {
  const data = await contractGet('/api/v1/stickies') as ApiSchema<'StickyListResponseDto'>;
  return (data?.stickies || []).map((sticky) => normalizeSticky(toStickyInput(sticky)));
};

export const getStickyById = async (stickyId: string): Promise<Sticky> => {
  const res = await contractGetPath<'/api/v1/stickies/{stickyId}', ApiSchema<'SingleStickyResponseDto'>>(
    '/api/v1/stickies/{stickyId}', { stickyId },
  );
  return normalizeSticky(toStickyInput(res.sticky));
};

export const createSticky = async (variables?: {
  id?: string;
  title?: string;
  content?: string;
  color?: string;
  position?: { x: number; y: number };
}): Promise<Sticky> => {
  const res = await contractPost('/api/v1/stickies', {
    color: (variables?.color as StickyColor | undefined) ?? 'yellow-1',
    ...(variables?.id ? { id: variables.id } : {}),
    ...(variables?.title ? { title: variables.title } : {}),
    ...(variables?.content ? { content: variables.content } : {}),
    ...(variables?.position ? { position: variables.position } : {}),
  }) as ApiSchema<'SingleStickyResponseDto'>;
  return normalizeSticky(toStickyInput(res.sticky));
};

export const updateSticky = async (stickyId: string, updates: Partial<Sticky>): Promise<Sticky> => {
  const { id: _ignoredId, createdAt: _ignoredCreatedAt, updatedAt: _ignoredUpdatedAt, ...payload } = updates;
  const res = await contractPatchPath<'/api/v1/stickies/{stickyId}', ApiSchema<'SingleStickyResponseDto'>>(
    '/api/v1/stickies/{stickyId}', { stickyId }, {
      color: (payload.color as StickyColor | undefined) ?? 'yellow-1',
      ...payload,
    },
  );
  return normalizeSticky(toStickyInput(res.sticky));
};

export const deleteSticky = async (stickyId: string) => {
  return contractDeletePath('/api/v1/stickies/{stickyId}', { stickyId });
};

export interface ReorderStickiesResponse {
  success: boolean;
  count: number;
  stickies?: Sticky[];
}

export const reorderStickies = async (
  stickyIds: string[] = [],
): Promise<ReorderStickiesResponse> => {
  const res = await contractPut('/api/v1/stickies/reorder', { stickyIds }) as ApiSchema<'ReorderStickiesResponseDto'>;
  return {
    success: Boolean(res?.success),
    count: res?.count ?? 0,
    stickies: res?.stickies
      ? res.stickies.map((sticky) => normalizeSticky(toStickyInput(sticky)))
      : undefined,
  };
};

