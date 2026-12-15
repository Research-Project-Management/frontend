'use client';

import { useEffect, useState } from 'react';

export function useCallElapsedSeconds(
  connectedAtMs: number | null,
  isActive: boolean,
): number {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (!connectedAtMs || !isActive) {
      setElapsedSeconds(0);
      return;
    }
    setElapsedSeconds(
      Math.max(0, Math.floor((Date.now() - connectedAtMs) / 1000)),
    );
    const timer = setInterval(() => {
      setElapsedSeconds(
        Math.max(0, Math.floor((Date.now() - connectedAtMs) / 1000)),
      );
    }, 1000);
    return () => clearInterval(timer);
  }, [connectedAtMs, isActive]);

  return connectedAtMs && isActive ? elapsedSeconds : 0;
}
