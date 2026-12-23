'use client';

import React, { useEffect } from 'react';
import { logger } from '@/shared/lib/logger';
import { ErrorState } from '@/shared/components/ui/ErrorState';

export default function PagesRouteError({
  error,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    logger.error('Pages route error captured', error, { digest: error.digest });
  }, [error]);

  return (
    <ErrorState
      title="Pages is currently unavailable"
      description="An issue occurred while loading space documents. Other project data and modules remain safe."
      error={error}
    />
  );
}
