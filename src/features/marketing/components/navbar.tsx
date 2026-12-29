'use client';

import { useState, useEffect, useCallback } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Menu, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { useMarketingAuthCta } from '../hooks/use-marketing-auth-cta';

export default function Navbar() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const { isAuthenticated } = useMarketingAuthCta();
  const shouldReduceMotion = useReducedMotion();

  const handleScroll = useCallback(() => {
    setIsScrolled(window.scrollY > 10);
  }, []);

  useEffect(() => {
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [handleScroll]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMenuOpen(false);
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, []);

  return (
    <nav
      className={`fixed top-0 z-50 w-full border-b border-border transition-colors duration-150 ${
        isScrolled
          ? 'bg-background/90 backdrop-blur-md'
          : 'bg-background/80 backdrop-blur-sm'
      }`}
      aria-label='Main navigation'
    >
      <div className='flux-container'>
        <div className='flex justify-between items-center h-12'>
          {/* Logo */}
          <div className='flex items-center'>
            <Link
              href='/'
              className='flex gap-2.5 items-center min-h-10 shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring'
              onClick={() => setIsMenuOpen(false)}
              aria-label='Flux home'
            >
              <Image
                src='/Flux.svg'
                width={24}
                height={24}
                priority
                className='size-6 shrink-0 object-contain'
                alt='Flux'
              />
              <span className='font-semibold text-lg tracking-tight text-foreground'>
                Flux
              </span>
            </Link>
          </div>

          {/* Desktop Actions */}
          <div className='hidden md:flex items-center gap-2'>
            {isAuthenticated ? (
              <Link
                href='/home'
                className='flex h-8 items-center rounded-md bg-primary px-3 text-13 font-medium text-primary-foreground transition-colors duration-120 hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer shrink-0'
              >
                Open app
              </Link>
            ) : (
              <>
                <Link
                  href='/login'
                  className='flex h-8 items-center px-3 text-13 font-medium text-foreground rounded-md hover:bg-muted transition-colors duration-120 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer shrink-0'
                >
                  Sign in
                </Link>
                <Link
                  href='/register'
                  className='flex h-8 items-center rounded-md bg-primary px-3 text-13 font-medium text-primary-foreground transition-colors duration-120 hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer shrink-0'
                >
                  Get started
                </Link>
              </>
            )}
          </div>

          {/* Mobile Menu Button (44x44px touch target) */}
          <Button variant="ghost" size="icon-xl"
            type='button'
            className='flex items-center justify-center size-11 rounded-md text-foreground transition-colors duration-120 hover:bg-muted md:hidden focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer'
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={isMenuOpen}
          >
            {isMenuOpen ? (
              <X className='size-5 shrink-0' aria-hidden='true' />
            ) : (
              <Menu className='size-5 shrink-0' aria-hidden='true' />
            )}
          </Button>
        </div>

        {/* Mobile Menu */}
        <AnimatePresence>
          {isMenuOpen && (
            <motion.div
              initial={shouldReduceMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: -6 }}
              animate={{
                opacity: 1,
                y: 0,
                transition: shouldReduceMotion
                  ? { duration: 0.01 }
                  : { duration: 0.16, ease: [0.16, 1, 0.3, 1] },
              }}
              exit={
                shouldReduceMotion
                  ? { opacity: 0, transition: { duration: 0.01 } }
                  : { opacity: 0, y: -4, transition: { duration: 0.1, ease: 'easeIn' } }
              }
              className='md:hidden py-4 border-t border-border'
            >
              <div className='flex flex-col gap-2'>
                {isAuthenticated ? (
                  <Link
                    href='/home'
                    className='flex items-center justify-center h-9 rounded-md bg-primary px-4 text-13 font-medium text-primary-foreground transition-colors duration-120 hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer shrink-0'
                    onClick={() => setIsMenuOpen(false)}
                  >
                    Open app
                  </Link>
                ) : (
                  <>
                    <Link
                      href='/login'
                      className='flex items-center justify-center h-9 rounded-md border border-border bg-card px-4 text-13 font-medium text-foreground transition-colors duration-120 hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer shrink-0'
                      onClick={() => setIsMenuOpen(false)}
                    >
                      Sign in
                    </Link>
                    <Link
                      href='/register'
                      className='flex items-center justify-center h-9 rounded-md bg-primary px-4 text-13 font-medium text-primary-foreground transition-colors duration-120 hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer shrink-0'
                      onClick={() => setIsMenuOpen(false)}
                    >
                      Get started
                    </Link>
                  </>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </nav>
  );
}
