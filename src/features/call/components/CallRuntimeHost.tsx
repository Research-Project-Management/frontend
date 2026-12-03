'use client';

import React, { useEffect } from 'react';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { callController } from '../realtime/call-controller';
import { ActiveCallOverlay } from './ActiveCallOverlay';
import { CallPipDock } from './CallPipDock';
import { IncomingCallBanner } from './IncomingCallBanner';

export function CallRuntimeHost() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user?.id) return;
    return callController.mount(user.id);
  }, [user?.id]);

  if (!user?.id) {
    return null;
  }

  return (
    <>
      <IncomingCallBanner />
      <ActiveCallOverlay />
      <CallPipDock />
    </>
  );
}
