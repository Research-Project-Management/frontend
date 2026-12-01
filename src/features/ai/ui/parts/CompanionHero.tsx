'use client';

import React from 'react';
import { cn } from '@/shared/lib/utils';

export interface CompanionHeroProps {
  compact?: boolean;
  size?: 'compact' | 'welcome' | 'default';
  active?: boolean;
  className?: string;
}

export function CompanionHero({
  compact = false,
  size,
  active = false,
  className,
}: CompanionHeroProps) {
  const resolvedSize = size ?? (compact ? 'compact' : 'default');

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center select-none',
        resolvedSize === 'welcome'
          ? 'py-1'
          : resolvedSize === 'compact'
            ? 'py-2'
            : 'py-4',
        className,
      )}
    >
      {/* Central Luminous 3D AI Orb */}
      <div
        className={cn(
          'group/orb relative flex items-center justify-center',
          resolvedSize === 'welcome'
            ? 'size-14 sm:size-16'
            : resolvedSize === 'compact'
              ? 'size-16 sm:size-18'
              : 'size-24 sm:size-26',
        )}
      >
        {/* Soft optical bloom hugging the sphere */}
        <div
          className={cn(
            'absolute inset-0.5 rounded-full blur-xl pointer-events-none transition-opacity duration-200 ease-out motion-reduce:transition-none',
            active
              ? 'opacity-65 dark:opacity-50'
              : 'opacity-40 dark:opacity-30 group-hover/orb:opacity-60 dark:group-hover/orb:opacity-45',
          )}
          style={{
            background:
              'radial-gradient(circle at 45% 45%, rgba(51, 112, 255, 0.5) 0%, rgba(249, 120, 2, 0.35) 55%, transparent 75%)',
          }}
          aria-hidden="true"
        />

        {/* Sphere body + specular highlight (lifts subtly on hover or composer focus) */}
        <div
          className={cn(
            'relative size-full rounded-full transition-transform duration-200 ease-out motion-reduce:transition-none motion-reduce:transform-none',
            active
              ? '-translate-y-0.5'
              : 'group-hover/orb:-translate-y-0.5',
          )}
        >
          <img
            src="/Chat.svg"
            alt="Flux AI"
            className="relative size-full object-contain select-none rounded-full drop-shadow-[0_12px_28px_rgba(51,112,255,0.22)] dark:drop-shadow-[0_14px_32px_rgba(0,0,0,0.48)] z-10"
            draggable={false}
          />

          {/* 3D Glass Specular Highlight */}
          <div
            className="absolute inset-0 rounded-full pointer-events-none z-20"
            style={{
              background:
                'radial-gradient(circle at 34% 24%, rgba(255, 255, 255, 0.8) 0%, rgba(255, 255, 255, 0.2) 35%, transparent 62%)',
              mixBlendMode: 'overlay',
            }}
            aria-hidden="true"
          />
        </div>

        {/* Natural Floor Contact Shadow */}
        <div
          className={cn(
            'absolute -bottom-2 rounded-[100%] bg-foreground/10 dark:bg-foreground/20 blur-xs pointer-events-none transition-opacity duration-200 ease-out motion-reduce:transition-none',
            resolvedSize === 'welcome'
              ? 'w-10 h-1.5'
              : resolvedSize === 'compact'
                ? 'w-11 h-1.5'
                : 'w-16 h-2',
            active
              ? 'opacity-70'
              : 'opacity-100 group-hover/orb:opacity-75',
          )}
          aria-hidden="true"
        />
      </div>
    </div>
  );
}

export default CompanionHero;
