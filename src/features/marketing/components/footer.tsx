import Image from 'next/image';
import Link from 'next/link';

const GithubIcon = ({
  className,
  'aria-hidden': ariaHidden,
}: {
  className?: string;
  'aria-hidden'?: boolean | 'true' | 'false';
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden={ariaHidden}
  >
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
    />
  </svg>
);

const CURRENT_YEAR = new Date().getFullYear();

export default function Footer() {
  const currentYear = CURRENT_YEAR;

  return (
    <footer className='border-t border-border bg-background' aria-label='Site footer'>
      <div className='flux-container pt-10 pb-6'>
        <div className='grid grid-cols-2 md:grid-cols-[1.6fr_1fr_1fr_1fr] gap-x-8 gap-y-8 lg:gap-x-12'>

          {/* Brand */}
          <div className='col-span-2 md:col-span-1 space-y-3'>
            <Link
              href='/'
              className='inline-flex items-center gap-2 shrink-0'
              aria-label='Flux home'
            >
              <Image
                src='/Flux.svg'
                width={24}
                height={24}
                className='size-6 shrink-0 object-contain'
                alt='Flux'
              />
              <span className='font-semibold text-lg tracking-tight text-foreground'>
                Flux
              </span>
            </Link>
            <p className='text-13 text-muted-foreground leading-relaxed max-w-xs'>
              The research management system for academic teams.
            </p>
            <a
              href='https://github.com/Research-Project-Management'
              target='_blank'
              rel='noopener noreferrer'
              className='inline-flex items-center gap-1.5 text-13 text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-sm'
              aria-label='View Flux on GitHub (opens in new tab)'
            >
              <GithubIcon className='size-4' aria-hidden='true' />
              GitHub
            </a>
          </div>

          {/* Product */}
          <nav aria-label='Product links'>
            <h3 className='text-sm font-semibold text-foreground mb-3'>
              Product
            </h3>
            <ul className='space-y-1.5'>
              <FooterLink href='/#features' label='Features' />
              <FooterLink href='/#how-it-works' label='How it works' />
              <FooterLink href='https://github.com/Research-Project-Management/frontend#readme' label='Documentation' isExternal />
              <FooterLink href='https://github.com/Research-Project-Management/frontend/releases' label='Changelog' isExternal />
            </ul>
          </nav>

          {/* Team / Community */}
          <nav aria-label='Community links'>
            <h3 className='text-sm font-semibold text-foreground mb-3'>
              Community
            </h3>
            <ul className='space-y-1.5'>
              <FooterLink href='https://github.com/Research-Project-Management' label='GitHub Organization' isExternal />
              <FooterLink href='https://github.com/Research-Project-Management/frontend/issues' label='Report an issue' isExternal />
              <FooterLink href='mailto:ngotanthanh72.29@gmail.com' label='Contact team' isExternal />
            </ul>
          </nav>

          {/* Legal */}
          <nav aria-label='Legal links'>
            <h3 className='text-sm font-semibold text-foreground mb-3'>
              Legal
            </h3>
            <ul className='space-y-1.5'>
              <FooterLink href='/privacy' label='Privacy Policy' />
              <FooterLink href='/terms' label='Terms of Service' />
            </ul>
          </nav>
        </div>

        {/* Bottom */}
        <div className='mt-8 pt-5 border-t border-border flex items-center justify-center text-center'>
          <p className='text-13 text-muted-foreground'>
            © {currentYear} Flux. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}

function FooterLink({
  href,
  label,
  isExternal,
}: {
  href: string;
  label: string;
  isExternal?: boolean;
}) {
  if (isExternal) {
    return (
      <li>
        <a
          href={href}
          target='_blank'
          rel='noopener noreferrer'
          aria-label={`${label} (opens in new tab)`}
          className='inline-flex items-center py-1.5 sm:py-0.5 text-13 text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-sm'
        >
          {label}
        </a>
      </li>
    );
  }

  return (
    <li>
      <Link
        href={href}
        className='inline-flex items-center py-1.5 sm:py-0.5 text-13 text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-sm'
      >
        {label}
      </Link>
    </li>
  );
}
