'use client';

import React, { useEffect } from 'react';
import { attemptChunkLoadRecovery } from '@/shared/lib/chunk-reload';
import { PlaneErrorState } from '@/shared/components/ui/PlaneErrorState';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    attemptChunkLoadRecovery(error);
  }, [error]);

  return (
    <PlaneErrorState
      isFullPage
      title="An unexpected error occurred"
      description="The application encountered an unexpected rendering error. Your saved data remains safe."
      error={error}
      reset={reset}
    />
  );
}
