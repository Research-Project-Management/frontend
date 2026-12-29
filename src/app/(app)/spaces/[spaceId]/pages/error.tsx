'use client';

import React, { useEffect } from 'react';
import { logger } from '@/shared/lib/logger';
import { ErrorState } from '@/shared/components/ui/ErrorState';

export default function ProjectPagesRouteError({
  error,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    logger.error('Project pages route error captured', error, { digest: error.digest });
  }, [error]);

  return (
    <ErrorState
      title="Project pages are currently unavailable"
      description="An issue occurred while loading documents for this project. Other project data and modules remain safe."
      error={error}
    />
  );
}
