'use client';

import React from 'react';
import '@/shared/styles/globals.css';
import { ErrorState } from '@/shared/components/ui/ErrorState';

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en" className="font-sans antialiased" suppressHydrationWarning>
      <body
        className="font-sans antialiased bg-background text-foreground min-h-dvh flex flex-col"
        suppressHydrationWarning
      >
        <ErrorState
          isFullPage
          title="An unexpected error occurred"
          description="The application encountered an unexpected rendering error. Your saved data remains safe."
          error={error}
        />
      </body>
    </html>
  );
}
