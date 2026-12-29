'use client';

import React, { useEffect } from 'react';
import { logger } from '@/shared/lib/logger';
import { ErrorState } from '@/shared/components/ui/ErrorState';

export default function ProjectWritingRouteError({
  error,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    logger.error('Project writing route error captured', error, { digest: error.digest });
  }, [error]);

  return (
    <ErrorState
      title="Project writing is currently unavailable"
      description="An issue occurred while loading research documents for this project. Other project modules remain safe."
      error={error}
    />
  );
}
