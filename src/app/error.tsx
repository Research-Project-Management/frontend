'use client';

import React, { useEffect } from 'react';
import { attemptChunkLoadRecovery } from '@/shared/lib/chunk-reload';
import { ErrorState } from '@/shared/components/ui/ErrorState';

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    attemptChunkLoadRecovery(error);
  }, [error]);

  return (
    <ErrorState
      isFullPage
      title="An unexpected error occurred"
      description="The application encountered an unexpected rendering error. Your saved data remains safe."
      error={error}
    />
  );
}
