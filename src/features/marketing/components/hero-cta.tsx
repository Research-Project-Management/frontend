import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

export function HeroCta() {
  return (
    <div className='flex flex-col sm:flex-row gap-2.5 justify-center pt-2'>
      <Link
        href='/register'
        className='group flex h-9 max-md:h-11 items-center justify-center gap-2 rounded-md bg-primary px-4 text-13 font-medium text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer shrink-0'
      >
        Start for free
        <ArrowRight
          className='size-3.5 transition-transform group-hover:translate-x-0.5 shrink-0'
          aria-hidden='true'
        />
      </Link>
      <a
        href='#features'
        className='flex h-9 max-md:h-11 items-center justify-center rounded-md border border-border bg-card shadow-hairline px-4 text-13 font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer shrink-0'
      >
        Explore features
      </a>
    </div>
  );
}
