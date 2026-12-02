'use client';

import { useRef, useSyncExternalStore, type ReactNode } from 'react';
import { motion, useInView, useReducedMotion } from 'framer-motion';

const snappyEase = [0.16, 1, 0.3, 1] as const;
const emptySubscribe = () => () => {};

/**
 * Ensures client-only preferences (such as prefers-reduced-motion) do not cause
 * React SSR hydration mismatch errors, and guarantees SSR HTML renders at opacity: 1.
 */
function useHydrated(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

interface MotionRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  duration?: number;
  yOffset?: number;
  once?: boolean;
}

export function MotionReveal({
  children,
  className,
  delay = 0,
  duration = 0.2,
  yOffset = 10,
  once = true,
}: MotionRevealProps) {
  const ref = useRef(null);
  const isInView = useInView(ref, { once, margin: '-40px 0px' });
  const isHydrated = useHydrated();
  const shouldReduceRaw = useReducedMotion();
  const shouldReduce = isHydrated && Boolean(shouldReduceRaw);

  const isVisible = !isHydrated || shouldReduce || isInView;

  return (
    <motion.div
      ref={ref}
      className={className}
      initial={false}
      animate={isVisible ? { opacity: 1, y: 0 } : { opacity: 0, y: yOffset }}
      transition={{
        duration: shouldReduce ? 0.01 : duration,
        delay: shouldReduce ? 0 : delay,
        ease: snappyEase,
      }}
    >
      {children}
    </motion.div>
  );
}
