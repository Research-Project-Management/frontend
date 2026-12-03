'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { MotionConfig } from 'framer-motion';
import { QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { getQueryClient } from "@/shared/lib/get-query-client";

import { ErrorBoundary } from "@/shared/components/ui/error-boundary";
import { TooltipProvider } from "@/shared/components/ui/tooltip";
import { ThemeProvider } from "@/shared/providers/theme-provider";
import { WebVitalsReporter } from "@/shared/components/telemetry/WebVitalsReporter";

const CallRuntimeHost = dynamic(
  () => import('@/features/call').then((m) => m.CallRuntimeHost),
  { ssr: false, loading: () => null },
);


export default function Providers({ children }: { children: React.ReactNode }) {
  const queryClient = getQueryClient();

  return (
    <ErrorBoundary>
      <WebVitalsReporter />
      <MotionConfig reducedMotion="user">
        <ThemeProvider>
          <QueryClientProvider client={queryClient}>
            <TooltipProvider delayDuration={1000} skipDelayDuration={300} disableHoverableContent={true}>
              {children}
              <CallRuntimeHost />
            </TooltipProvider>
            {process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_ENABLE_DEVTOOLS === 'true' && (
              <ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-left" />
            )}
          </QueryClientProvider>
        </ThemeProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}

