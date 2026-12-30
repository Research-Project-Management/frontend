import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { ApiError } from '@/shared/types/api.types';
import { ItemsService } from '@/features/library/sdk/clients/items.client';
import { SearchService } from '@/features/library/sdk/clients/search-state.client';
import { useLibraryItemsQuery } from '@/features/library/sdk/queries/catalog.queries';

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe('library search query fallback', () => {
  it('propagates permission errors from /search without calling the catalog fallback', async () => {
    const searchSpy = vi.spyOn(SearchService, 'search').mockRejectedValue(
      new ApiError({ message: 'Forbidden', statusCode: 403 }),
    );
    const getAllSpy = vi.spyOn(ItemsService, 'getAll').mockResolvedValue({ items: [], total: 0 });

    const { result } = renderHook(
      () => useLibraryItemsQuery('personal-space-1', { search: 'needle' }),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(ApiError);
    expect(searchSpy).toHaveBeenCalledOnce();
    expect(getAllSpy).not.toHaveBeenCalled();
  });

  it('falls back to the catalog query when /search is unavailable', async () => {
    vi.spyOn(SearchService, 'search').mockRejectedValue(
      new ApiError({ message: 'Service unavailable', statusCode: 503 }),
    );
    const getAllSpy = vi.spyOn(ItemsService, 'getAll').mockResolvedValue({
      items: [],
      total: 0,
      meta: null,
    });

    const { result } = renderHook(
      () => useLibraryItemsQuery('personal-space-1', { search: 'needle' }),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getAllSpy).toHaveBeenCalledOnce();
  });
});
