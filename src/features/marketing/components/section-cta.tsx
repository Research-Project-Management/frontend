'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { hasAuthToken, getAuthToken } from '@/shared/lib/token-storage';
import { isTokenValid } from '@/shared/utils/auth-token.util';

const emptySubscribe = () => () => {};
const getClientHasValidToken = () =>
  hasAuthToken() && isTokenValid(getAuthToken());

export function SectionCta() {
  const { user } = useAuth();
  const hasValidToken = useSyncExternalStore(
    emptySubscribe,
    getClientHasValidToken,
    () => false,
  );
  const isAuthenticated = Boolean(user || hasValidToken);

  return (
    <div className='flex flex-col sm:flex-row gap-2.5 justify-center pt-2'>
      <Link
        href={isAuthenticated ? '/home' : '/register'}
        className='group flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-13 font-medium text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer shrink-0'
      >
        {isAuthenticated ? 'Open to project' : 'Get started'}
        <ArrowRight className='size-3.5 transition-transform group-hover:translate-x-0.5 shrink-0' aria-hidden='true' />
      </Link>
      <a
        href='https://github.com/Research-Project-TDTU'
        target='_blank'
        rel='noopener noreferrer'
        aria-label='View Flux on GitHub (opens in new tab)'
        className='flex h-9 items-center justify-center gap-1.5 rounded-md border border-border bg-card shadow-hairline px-4 text-13 font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer shrink-0'
      >
        View on GitHub
        <ArrowUpRight className='size-3.5 shrink-0' aria-hidden='true' />
      </a>
    </div>
  );
}
