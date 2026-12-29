import { describe, expect, it, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  buildArxivFeedSuggestions,
  getRecommendedSubsystemForRole,
  getSubsystemHref,
} from '@/features/onboarding/constants/onboarding.constants';
import { normalizeCitationStyleId } from '@/features/library/domain/citations';
import {
  isProductTourCompletedLocal,
  isProductTourPending,
  markProductTourCompleted,
  markProductTourPending,
} from '@/features/onboarding/tour/use-product-tour';
import { ProductTourController } from '@/features/onboarding/tour/ProductTourController';
import { APP_EVENTS, emitAppEvent } from '@/config/events';

const driveSpy = vi.fn();
const apiFetchMock = vi.fn();

vi.mock('driver.js', () => ({
  driver: vi.fn((config: { onDestroyed?: () => void }) => ({
    drive: () => {
      driveSpy();
      config.onDestroyed?.();
    },
  })),
}));

vi.mock('@/features/auth/hooks/use-auth', () => ({
  useAuth: () => ({
    user: { id: 'user-onboarding-1', email: 'researcher@flux.edu', name: 'Dr. Ada' },
    isLoading: false,
  }),
}));

vi.mock('@/shared/lib/contract-api', () => ({
  contractGet: (...args: unknown[]) => apiFetchMock(...args),
  contractPut: (...args: unknown[]) => apiFetchMock(...args),
}));

describe('Onboarding & Product Tour End-to-End Wiring', () => {
  beforeEach(() => {
    driveSpy.mockClear();
    apiFetchMock.mockReset();
    localStorage.clear();
    sessionStorage.clear();
    document.body.innerHTML = '';

    // Mount visible shell tour anchors so getVisibleSteps() resolves > 0 steps
    const anchor = document.createElement('div');
    anchor.setAttribute('data-tour', 'space-switcher');
    Object.defineProperty(anchor, 'getBoundingClientRect', {
      value: () => ({ width: 120, height: 32, top: 0, left: 0, right: 120, bottom: 32 }),
    });
    document.body.appendChild(anchor);
  });

  it('maps all 5 onboarding citation styles cleanly to canonical Library CSL style IDs', () => {
    expect(normalizeCitationStyleId('ieee')).toBe('ieee');
    expect(normalizeCitationStyleId('acm')).toBe('association-for-computing-machinery');
    expect(normalizeCitationStyleId('springer_lncs')).toBe(
      'springer-lecture-notes-in-computer-science',
    );
    expect(normalizeCitationStyleId('apa')).toBe('apa-7th');
    expect(normalizeCitationStyleId('tcvn')).toBe('tcvn');
  });

  it('builds personalized arXiv RSS feed suggestions from onboarding researchFields with CS defaults', () => {
    const custom = buildArxivFeedSuggestions(['cs.CR', 'cs.SE']);
    expect(custom.map((item) => item.code)).toEqual(['cs.CR', 'cs.SE']);
    expect(custom[0]?.url).toBe('https://rss.arxiv.org/rss/cs.CR');
    expect(custom[0]?.title).toContain('arXiv cs.CR');

    const fallback = buildArxivFeedSuggestions([]);
    expect(fallback.map((item) => item.code)).toEqual(['cs.AI', 'cs.LG', 'cs.CL']);
  });

  it('recommends starting subsystems accurately by academic role', () => {
    expect(getRecommendedSubsystemForRole('lecturer')).toBe('projects');
    expect(getRecommendedSubsystemForRole('researcher')).toBe('projects');
    expect(getRecommendedSubsystemForRole('phd_candidate')).toBe('library');
    expect(getSubsystemHref('experiments')).toBe('/experiments');
    expect(getSubsystemHref('home')).toBe('/home');
  });

  it('tracks per-user localStorage pending/completed tour keys without cross-user collision', () => {
    markProductTourPending('user-a');
    expect(isProductTourPending('user-a')).toBe(true);
    expect(isProductTourPending('user-b')).toBe(false);

    markProductTourCompleted('user-a');
    expect(isProductTourPending('user-a')).toBe(false);
    expect(isProductTourCompletedLocal('user-a')).toBe(true);
    expect(isProductTourCompletedLocal('user-b')).toBe(false);
  });

  it('auto-starts ProductTourController from server tourPending state across devices and syncs completion back to DB', async () => {
    apiFetchMock.mockImplementation(async (path: string, ...args: unknown[]) => {
      if (path === '/api/v1/users/settings' && args[1] === undefined) {
        return {
      settings: {
        preferences: {
          onboarding: {
            completed: true,
            tourPending: true,
            tourCompleted: false,
          },
        },
      },
        };
      }
      return {
      success: true,
      settings: {
        preferences: {
          onboarding: {
            completed: true,
            tourPending: false,
            tourCompleted: true,
          },
        },
      },
      };
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ProductTourController />
      </QueryClientProvider>,
    );

    await waitFor(
      () => {
        expect(driveSpy).toHaveBeenCalledTimes(1);
      },
      { timeout: 2500 },
    );

    await waitFor(() => {
      expect(apiFetchMock).toHaveBeenCalledWith(
        '/api/v1/users/settings',
        expect.objectContaining({
          settings: {
            preferences: {
              onboarding: expect.objectContaining({
                tourPending: false,
                tourCompleted: true,
              }),
            },
          },
        }),
      );
    });
    expect(isProductTourCompletedLocal('user-onboarding-1')).toBe(true);
  });

  it('launches tour manually on APP_EVENTS.START_PRODUCT_TOUR from Command Palette', async () => {
    markProductTourCompleted('user-onboarding-1');
    apiFetchMock.mockImplementation(async (path: string, ...args: unknown[]) => {
      if (path === '/api/v1/users/settings' && args[1] === undefined) {
        return {
      settings: {
        preferences: {
          onboarding: {
            completed: true,
            tourPending: false,
            tourCompleted: true,
          },
        },
      },
        };
      }
      return { success: true, settings: {} };
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ProductTourController />
      </QueryClientProvider>,
    );

    emitAppEvent(APP_EVENTS.START_PRODUCT_TOUR);

    await waitFor(
      () => {
        expect(driveSpy).toHaveBeenCalledTimes(1);
      },
      { timeout: 1500 },
    );
  });
});
