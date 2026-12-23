'use client';

import React, { useEffect } from 'react';
import { logger } from '@/shared/lib/logger';
import { ErrorState } from '@/shared/components/ui/ErrorState';

export default function ChatRouteError({
  error,
}: {
  error: Error & { digest?: string };
  reset?: () => void;
}) {
  useEffect(() => {
    logger.error('Chat route error captured', error, { digest: error.digest });
  }, [error]);

  return (
    <ErrorState
      title="Chat is currently unavailable"
      description="An issue occurred while loading messages and channels. Other spaces remain safe."
      error={error}
      isFullPage
    />
  );
}
