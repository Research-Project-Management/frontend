'use client';

import React, { useEffect } from 'react';
import { logger } from '@/shared/lib/logger';
import { ErrorState } from '@/shared/components/ui/ErrorState';

export default function WritingRouteError({
  error,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    logger.error('Writing route error captured', error, { digest: error.digest });
  }, [error]);

  return (
    <ErrorState
      title="Writing is currently unavailable"
      description="An issue occurred while loading research documents. Other modules remain safe."
      error={error}
    />
  );
}
