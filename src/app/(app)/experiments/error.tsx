'use client';

import React, { useEffect } from 'react';
import { logger } from '@/shared/lib/logger';
import { ErrorState } from '@/shared/components/ui/ErrorState';

export default function ExperimentsRouteError({
  error,
}: {
  error: Error & { digest?: string };
  reset?: () => void;
}) {
  useEffect(() => {
    logger.error('Experiments route error captured', error, { digest: error.digest });
  }, [error]);

  return (
    <ErrorState
      title="Experiments is currently unavailable"
      description="An issue occurred while loading your experiment runs and research artifacts."
      error={error}
    />
  );
}
