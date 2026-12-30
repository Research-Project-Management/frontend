import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import * as sharedApi from '@/shared/lib/api';
import {
  AI_SELECTED_MODEL_KEY,
  fluxTransport,
  getStoredModelId,
  setStoredModelId,
} from '@/features/ai/transport/flux';
import { markModelUnavailable } from '@/features/ai/transport/preferences';
import { ModelSelector } from '@/features/ai/ui/composer/ModelSelector';

function renderSelector() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ModelSelector />
    </QueryClientProvider>,
  );
}

describe('ModelSelector', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    setStoredModelId('auto');
  });

  afterEach(() => {
    cleanup();
  });

  it('renders clean single-line options, persists chosen model, and sends canonical modelId on stream & resume', async () => {
    const listSpy = vi.spyOn(fluxTransport, 'listModels').mockResolvedValueOnce([
      {
        id: 'auto',
        label: 'Auto',
        provider: 'Flux Gateway',
        tier: 'auto',
        context_window: 128_000,
        is_default: true,
      },
      {
        id: 'deepseek-v4-flash',
        label: 'DeepSeek V4 Flash',
        provider: 'DeepSeek',
        tier: 'fast',
        context_window: 128_000,
        is_default: false,
      },
      {
        id: 'claude-sonnet-4-6',
        label: 'Claude Sonnet 4.6',
        provider: 'Anthropic',
        tier: 'pro',
        context_window: 200_000,
        is_default: false,
      },
    ]);

    renderSelector();

    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledTimes(1);
    });

    const trigger = screen.getByRole('button', { name: 'Select AI model' });
    expect(trigger.textContent).toContain('Auto');

    fireEvent.pointerDown(trigger);
    const option = await screen.findByText('DeepSeek V4 Flash');
    fireEvent.click(option);

    await waitFor(() => {
      expect(trigger.textContent).toContain('DeepSeek V4 Flash');
      expect(window.localStorage.getItem(AI_SELECTED_MODEL_KEY)).toBe(
        'deepseek-v4-flash',
      );
    });

    const makeStream = () =>
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.close();
        },
      });
    const fetchSpy = vi
      .spyOn(sharedApi, 'apiRawFetch')
      .mockImplementation(async () => new Response(makeStream(), { status: 200 }));

    await fluxTransport.stream({
      messages: [{ role: 'user', content: 'Hello' }],
      context: { mode: 'chat', spaceId: 'sp-1' },
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/v1/ai/chat',
      'POST',
      expect.objectContaining({
        modelId: 'deepseek-v4-flash',
        context: undefined,
      }),
      expect.any(Object),
    );

    await fluxTransport.resume({
      chatId: 'chat-1',
      decision: { approved: true },
      spaceId: 'sp-1',
    });

    expect(fetchSpy).toHaveBeenLastCalledWith(
      '/api/v1/ai/chat/resume',
      'POST',
      expect.objectContaining({
        chatId: 'chat-1',
        modelId: 'deepseek-v4-flash',
      }),
      expect.any(Object),
    );

    // Switching back to auto omits modelId
    setStoredModelId('auto');
    await fluxTransport.stream({
      messages: [{ role: 'user', content: 'Auto again' }],
      context: { mode: 'chat', spaceId: 'sp-1' },
    });

    expect(fetchSpy).toHaveBeenLastCalledWith(
      '/api/v1/ai/chat',
      'POST',
      expect.objectContaining({
        modelId: undefined,
        context: undefined,
      }),
      expect.any(Object),
    );
  });

  it('resets unlisted localStorage model selection back to auto when catalog loads', async () => {
    window.localStorage.setItem(AI_SELECTED_MODEL_KEY, 'removed-model-id');
    vi.spyOn(sharedApi, 'apiFetch').mockResolvedValueOnce({
      models: [
        {
          id: 'auto',
          label: 'Auto',
          provider: 'Flux Gateway',
          tier: 'auto',
          context_window: 128_000,
          is_default: true,
        },
        {
          id: 'gemini-2.5-flash',
          label: 'Gemini 2.5 Flash',
          provider: 'Google',
          tier: 'fast',
          context_window: 1_000_000,
          is_default: false,
        },
      ],
    });

    await fluxTransport.listModels();
    expect(getStoredModelId()).toBe('auto');
  });

  it('hides platform model selector cleanly when BYOK is active in user settings cache', () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    client.setQueryData(['user', 'settings'], {
      settings: {
        editorConfig: {
          aiByok: {
            enabled: true,
            hasApiKey: true,
            provider: 'openai',
            model: 'gpt-4o',
          },
        },
      },
    });

    const { container } = render(
      <QueryClientProvider client={client}>
        <ModelSelector />
      </QueryClientProvider>,
    );

    expect(container.firstChild).toBeNull();
    expect(screen.queryByRole('button', { name: 'Select AI model' })).toBeNull();
  });

  it('does not render a model previously marked unavailable and resets it to Auto', async () => {
    setStoredModelId('deepseek-v4-pro');
    markModelUnavailable('deepseek-v4-pro');
    vi.spyOn(fluxTransport, 'listModels').mockResolvedValueOnce([
      {
        id: 'auto', label: 'Auto', provider: 'Flux Gateway', tier: 'auto',
        context_window: 128_000, is_default: true,
      },
      {
        id: 'deepseek-v4-pro', label: 'DeepSeek V4 Pro', provider: 'DeepSeek', tier: 'balanced',
        context_window: 128_000, is_default: false,
      },
    ]);

    renderSelector();
    const trigger = screen.getByRole('button', { name: 'Select AI model' });
    await waitFor(() => expect(trigger.textContent).toContain('Auto'));
    fireEvent.pointerDown(trigger);

    expect(screen.queryByText('DeepSeek V4 Pro')).toBeNull();
    expect(getStoredModelId()).toBe('auto');
  });
});
