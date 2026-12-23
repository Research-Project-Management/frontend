'use client';

import React, { useEffect } from 'react';
import { attemptChunkLoadRecovery } from '@/shared/lib/chunk-reload';
import { logger } from '@/shared/lib/logger';
import { ErrorState } from '@/shared/components/ui/ErrorState';

export default function AppRouteError({
  error,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    logger.error('App route crashed', error, { digest: error.digest });
    attemptChunkLoadRecovery(error);
  }, [error]);

  return (
    <ErrorState
      title="This view encountered an issue"
      description="Unable to load data for the current view. Navigation and other spaces remain safe."
      error={error}
    />
  );
}
