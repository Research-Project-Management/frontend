'use client';

import React, { useEffect } from 'react';
import { attemptChunkLoadRecovery } from '@/shared/lib/chunk-reload';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';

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
    <WorkspaceErrorState
      isFullPage
      title="An unexpected error occurred"
      description="The application encountered an unexpected rendering error. Your saved data remains safe."
      error={error}
    />
  );
}
