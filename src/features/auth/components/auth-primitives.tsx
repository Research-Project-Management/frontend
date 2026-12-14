'use client';

import type { ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { UseFormRegisterReturn } from 'react-hook-form';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { getSafeRedirectUrl } from '@/shared/utils/auth-token.util';

export const AUTH_LINK_CLASS =
  'inline-flex items-center min-h-7 px-1 -mx-1 rounded-sm text-primary font-medium hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring transition-colors shrink-0';

export function buildAuthRouteHref(
  basePath: '/login' | '/register' | '/forgot-password',
  redirectParam: string | null | undefined,
): string {
  const safeRedirect = getSafeRedirectUrl(redirectParam, '');
  if (!safeRedirect) return basePath;
  return `${basePath}?redirect=${encodeURIComponent(safeRedirect)}`;
}

export function formatOAuthErrorMessage(urlErr: string | null): string | null {
  if (!urlErr) return null;
  if (urlErr === 'google_token_failed') {
    return 'Failed to authenticate with Google. Please try again.';
  }
  if (urlErr === 'oauth_error') {
    return 'OAuth authentication error occurred. Please try again.';
  }
  return `Authentication failed: ${urlErr}`;
}

export function GithubGlyph({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
      />
    </svg>
  );
}

export function AuthStatusScreen({
  label,
  showVisibleText = false,
}: {
  label: string;
  showVisibleText?: boolean;
}) {
  return (
    <main
      className="flex min-h-dvh items-center justify-center bg-background px-4"
      suppressHydrationWarning
    >
      <div className="flex flex-col items-center gap-3" suppressHydrationWarning>
        <Loader2
          className="size-6 animate-spin motion-reduce:animate-none text-muted-foreground shrink-0"
          aria-hidden="true"
        />
        {showVisibleText ? (
          <p className="text-13 text-muted-foreground">{label}</p>
        ) : (
          <span className="sr-only">{label}</span>
        )}
      </div>
    </main>
  );
}

export function AuthShell({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main
      className="flex min-h-dvh items-center justify-center bg-background px-4 py-8"
      suppressHydrationWarning
    >
      <div className="mx-auto w-full max-w-sm flex flex-col gap-5">
        <div className="flex flex-col items-center gap-2.5 text-center">
          <Link
            className="shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            href="/"
            aria-label="Flux home"
          >
            <Image
              src="/Flux.svg"
              alt="Flux"
              width={40}
              height={40}
              priority
              className="size-10 object-contain"
            />
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {title}
          </h1>
          {description && (
            <p className="text-13 text-muted-foreground leading-relaxed">
              {description}
            </p>
          )}
        </div>

        <div className="rounded-md border border-border bg-card p-6 shadow-none flex flex-col gap-4">
          {children}
        </div>

        {footer && (
          <div className="text-center text-13 text-muted-foreground">
            {footer}
          </div>
        )}
      </div>
    </main>
  );
}

export function AuthPasswordInput({
  id,
  placeholder,
  autoComplete,
  visible,
  onToggleVisibility,
  errorMessage,
  errorId,
  registration,
}: {
  id: string;
  placeholder: string;
  autoComplete: 'current-password' | 'new-password';
  visible: boolean;
  onToggleVisibility: () => void;
  errorMessage?: string;
  errorId: string;
  registration: UseFormRegisterReturn;
}) {
  return (
    <>
      <div className="relative">
        <Input
          id={id}
          type={visible ? 'text' : 'password'}
          placeholder={placeholder}
          autoComplete={autoComplete}
          aria-invalid={Boolean(errorMessage)}
          aria-describedby={errorMessage ? errorId : undefined}
          className="h-9 pr-10 rounded-md"
          {...registration}
        />
        <button
          type="button"
          onClick={onToggleVisibility}
          className='absolute right-1.5 top-1/2 -translate-y-1/2 size-7 flex items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors duration-120 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring touch-manipulation before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden before:content-[""]'
          aria-label={visible ? 'Hide password' : 'Show password'}
        >
          {visible ? (
            <EyeOff className="size-4 shrink-0" />
          ) : (
            <Eye className="size-4 shrink-0" />
          )}
        </button>
      </div>
      {errorMessage && (
        <p id={errorId} className="text-12 text-destructive">
          {errorMessage}
        </p>
      )}
    </>
  );
}

export function AuthOAuthSection({
  onOAuthLogin,
}: {
  onOAuthLogin: (provider: 'google' | 'github') => void;
}) {
  return (
    <>
      <div className="relative flex items-center justify-center my-0.5">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-border" />
        </div>
        <div className="relative bg-card px-2.5 text-12 font-medium text-muted-foreground">
          Or continue with
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Button
          variant="outline"
          type="button"
          onClick={() => onOAuthLogin('google')}
          className="w-full h-9 max-md:h-11 gap-2 shadow-none cursor-pointer"
        >
          <Image
            src="/google.svg"
            alt=""
            aria-hidden="true"
            width={16}
            height={16}
            className="size-4 shrink-0"
          />
          Google
        </Button>
        <Button
          variant="outline"
          type="button"
          onClick={() => onOAuthLogin('github')}
          className="w-full h-9 max-md:h-11 gap-2 shadow-none cursor-pointer"
        >
          <GithubGlyph className="size-4 shrink-0" />
          GitHub
        </Button>
      </div>
    </>
  );
}
