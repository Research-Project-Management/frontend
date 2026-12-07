'use client';

import { useCallback } from 'react';
import { driver, type DriveStep } from 'driver.js';
import 'driver.js/dist/driver.css';
import { completeProductTourSetup } from '../services/onboarding.service';

const TOUR_COMPLETED_KEY = 'flux_product_tour_completed';
const TOUR_PENDING_KEY = 'flux_product_tour_pending';

function getCompletedKey(userId?: string): string {
  return userId ? `${TOUR_COMPLETED_KEY}:${userId}` : TOUR_COMPLETED_KEY;
}

function getPendingKey(userId?: string): string {
  return userId ? `${TOUR_PENDING_KEY}:${userId}` : TOUR_PENDING_KEY;
}

export function markProductTourPending(userId?: string) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(getPendingKey(userId), '1');
  } catch (_err) {
    // Ignore storage errors in private mode
  }
}

export function isProductTourCompletedLocal(userId?: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(getCompletedKey(userId)) === '1';
  } catch (_err) {
    // Ignore storage errors in private mode
    return false;
  }
}

export function isProductTourPending(userId?: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      localStorage.getItem(getPendingKey(userId)) === '1' &&
      localStorage.getItem(getCompletedKey(userId)) !== '1'
    );
  } catch (_err) {
    // Ignore storage errors in private mode
    return false;
  }
}

export function markProductTourCompleted(userId?: string) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(getCompletedKey(userId), '1');
  } catch (_err) {
    // Ignore storage errors in private mode
  }
  try {
    localStorage.removeItem(getPendingKey(userId));
  } catch (_err) {
    // Ignore storage errors in private mode
  }
}

const RAW_TOUR_STEPS: DriveStep[] = [
  {
    element: '[data-tour="space-switcher"]',
    popover: {
      title: 'Space Switcher',
      description:
        'Switch between Personal Space and Project Spaces, or create a new project.',
      side: 'bottom',
      align: 'start',
    },
  },
  {
    element: '[data-tour="nav-projects"]',
    popover: {
      title: 'Projects',
      description:
        'Organize milestones, work items across 5 views, and team progress.',
      side: 'right',
      align: 'start',
    },
  },
  {
    element: '[data-tour="nav-ai"]',
    popover: {
      title: 'AI',
      description:
        'Ask grounded questions from your library, synthesize papers, and refine drafts.',
      side: 'right',
      align: 'start',
    },
  },
  {
    element: '[data-tour="nav-library"]',
    popover: {
      title: 'Library',
      description:
        'Collect papers via DOI or arXiv, read and annotate PDFs, and export citations.',
      side: 'right',
      align: 'start',
    },
  },
  {
    element: '[data-tour="nav-labs"]',
    popover: {
      title: 'Labs',
      description:
        'Track datasets, checkpoints, experiment runs, and reproducibility protocols.',
      side: 'right',
      align: 'start',
    },
  },
  {
    element: '[data-tour="nav-pages"]',
    popover: {
      title: 'Pages',
      description:
        'Write research notes and collaborative LaTeX manuscripts with live PDF preview.',
      side: 'right',
      align: 'start',
    },
  },
];

function getVisibleSteps(): DriveStep[] {
  if (typeof document === 'undefined') return [];
  const resolved: DriveStep[] = [];
  for (const step of RAW_TOUR_STEPS) {
    if (typeof step.element !== 'string') {
      resolved.push(step);
      continue;
    }
    const matches = Array.from(document.querySelectorAll(step.element));
    const visibleEl = matches.find((el) => {
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });
    if (visibleEl) {
      resolved.push({ ...step, element: visibleEl });
    }
  }
  return resolved;
}

export function useProductTour(
  userId?: string,
  options?: { onCompleted?: () => void },
) {
  const onCompleted = options?.onCompleted;
  const startTour = useCallback((): boolean => {
    const steps = getVisibleSteps();
    if (steps.length === 0) return false;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const instance = driver({
      showProgress: true,
      progressText: '{{current}} / {{total}}',
      allowClose: true,
      animate: !prefersReducedMotion,
      overlayOpacity: 0.45,
      stagePadding: 6,
      stageRadius: 8,
      popoverClass: 'flux-driver-popover',
      nextBtnText: 'Next',
      prevBtnText: 'Back',
      doneBtnText: 'Done',
      steps,
      onDestroyed: () => {
        markProductTourCompleted(userId);
        if (userId) {
          void completeProductTourSetup()
            .then(() => {
              onCompleted?.();
            })
            .catch(() => {
              onCompleted?.();
            });
        } else {
          onCompleted?.();
        }
      },
    });

    instance.drive();
    return true;
  }, [userId, onCompleted]);

  return { startTour };
}
