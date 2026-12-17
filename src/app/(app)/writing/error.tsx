'use client';

import React, { useEffect } from 'react';
import { logger } from '@/shared/lib/logger';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';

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
    <WorkspaceErrorState
      title="Writing is currently unavailable"
      description="An issue occurred while loading research documents. Other modules remain safe."
      error={error}
    />
  );
}
