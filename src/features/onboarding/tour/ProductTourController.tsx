'use client';

import { useEffect } from 'react';
import { useAuth } from '@/features/auth/hooks/use-auth';
import {
  isProductTourPending,
  useProductTour,
} from './use-product-tour';

/**
 * Automatically starts the Product Tour once for new users
 * right after they finish or skip /onboarding.
 */
export function ProductTourController() {
  const { user } = useAuth();
  const userId = user?.id;
  const { startTour } = useProductTour(userId);

  useEffect(() => {
    if (!userId || !isProductTourPending(userId)) return;
    const timer = window.setTimeout(() => {
      startTour();
    }, 600);
    return () => window.clearTimeout(timer);
  }, [userId, startTour]);

  return null;
}
