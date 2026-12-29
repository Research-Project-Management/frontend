'use client';

import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { useMarketingAuthCta } from '../hooks/use-marketing-auth-cta';

export function SectionCta() {
  const { isAuthenticated } = useMarketingAuthCta();

  return (
    <div className='flex flex-col sm:flex-row gap-2.5 justify-center pt-2'>
      <Link
        href={isAuthenticated ? '/home' : '/register'}
        className='flex h-9 max-md:h-11 items-center justify-center rounded-md bg-primary px-4 text-13 font-medium text-primary-foreground transition-colors duration-120 hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer shrink-0'
      >
        {isAuthenticated ? 'Open app' : 'Get started'}
      </Link>
      <a
        href='https://github.com/Research-Project-Management'
        target='_blank'
        rel='noopener noreferrer'
        aria-label='View Flux on GitHub (opens in new tab)'
        className='flex h-9 max-md:h-11 items-center justify-center gap-1.5 rounded-md border border-border bg-card shadow-none px-4 text-13 font-medium text-foreground transition-colors duration-120 hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer shrink-0'
      >
        View on GitHub
        <ArrowUpRight className='size-3.5 shrink-0' aria-hidden='true' />
      </a>
    </div>
  );
}
