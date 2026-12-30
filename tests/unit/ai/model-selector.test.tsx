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

  it('keeps Auto outside and shows only Coming soon inside the dropdown', () => {
    renderSelector();

    const trigger = screen.getByRole('button', { name: 'Select AI model' });
    expect(trigger.textContent).toContain('Auto');
    expect(trigger.textContent).not.toContain('Coming soon');

    fireEvent.pointerDown(trigger);
    const menu = screen.getByRole('menu');
    expect(menu).toHaveTextContent('Coming soon');
    expect(menu).not.toHaveTextContent('Auto');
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
