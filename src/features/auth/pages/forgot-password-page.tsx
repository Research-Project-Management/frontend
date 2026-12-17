'use client';

import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import {
  AUTH_LINK_CLASS,
  AuthShell,
  buildAuthRouteHref,
} from '../components/auth-primitives';
import { useForgotPassword } from '../hooks/use-forgot-password';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';

const ForgotPasswordPage = () => {
  const {
    form: {
      register,
      formState: { errors },
    },
    email,
    redirectParam,
    isPending,
    isSubmitted,
    error,
    handleTryAgain,
    handleSubmit,
  } = useForgotPassword();

  const backToLoginHref = buildAuthRouteHref('/login', redirectParam);

  if (isSubmitted) {
    return (
      <AuthShell title="Check your email">
        <div className="text-center space-y-3">
          <p className="text-13 text-muted-foreground leading-relaxed">
            We&apos;ve sent a password reset link to{' '}
            <span className="font-semibold text-foreground break-all">{email}</span>
          </p>
          <p className="text-13 text-muted-foreground">
            Didn&apos;t receive the email? Check your spam folder or{' '}
            <Button variant="link"
              type="button"
              onClick={handleTryAgain}
              className={`${AUTH_LINK_CLASS} cursor-pointer touch-manipulation`}
            >
              try again
            </Button>
          </p>
        </div>
        <Button asChild size="lg" className="w-full max-md:h-11 cursor-pointer">
          <Link href={backToLoginHref}>Return to sign in</Link>
        </Button>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Reset your password"
      description="Enter your registered email address to receive password reset instructions."
      footer={
        <Link href={backToLoginHref} className={AUTH_LINK_CLASS}>
          Back to sign in
        </Link>
      }
    >
      {error && (
        <div
          role="alert"
          className="rounded-md border border-destructive/20 bg-destructive/10 px-3 py-2.5 text-13 text-destructive"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="email" className="text-12 font-medium text-foreground">
            Email
          </label>
          <Input
            id="email"
            type="email"
            placeholder="name@institution.edu"
            autoComplete="email"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'email-error' : undefined}
            className="h-9 rounded-md"
            {...register('email')}
          />
          {errors.email && (
            <p id="email-error" className="text-12 text-destructive">
              {errors.email.message}
            </p>
          )}
        </div>

        <Button
          type="submit"
          size="lg"
          className="w-full max-md:h-11 mt-1 cursor-pointer"
          disabled={isPending}
          aria-busy={isPending}
        >
          {isPending && (
            <Loader2 className="mr-1.5 size-4 animate-spin motion-reduce:animate-none shrink-0" />
          )}
          {isPending ? 'Sending...' : 'Send reset link'}
        </Button>
      </form>
    </AuthShell>
  );
};

export default ForgotPasswordPage;
