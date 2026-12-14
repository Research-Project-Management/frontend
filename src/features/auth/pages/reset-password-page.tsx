'use client';

import Link from 'next/link';
import { AlertCircle, Loader2 } from 'lucide-react';
import {
  AUTH_LINK_CLASS,
  AuthPasswordInput,
  AuthShell,
  buildAuthRouteHref,
} from '../components/auth-primitives';
import { useResetPassword } from '../hooks/use-reset-password';
import { Button } from '@/shared/components/ui/button';

const ResetPasswordPage = () => {
  const {
    form: {
      register,
      formState: { errors },
    },
    token,
    redirectParam,
    isPending,
    error,
    showPassword,
    setShowPassword,
    showConfirmPassword,
    setShowConfirmPassword,
    handleSubmit,
  } = useResetPassword();

  const loginHref = buildAuthRouteHref('/login', redirectParam);
  const forgotPasswordHref = buildAuthRouteHref('/forgot-password', redirectParam);

  return (
    <AuthShell
      title="Set new password"
      description="Enter and confirm your new password."
      footer={
        <Link href={loginHref} className={AUTH_LINK_CLASS}>
          Back to sign in
        </Link>
      }
    >
      {!token ? (
        <div className="space-y-4 text-center">
          <div
            role="alert"
            className="rounded-md border border-destructive/20 bg-destructive/10 px-3 py-2.5 text-13 text-destructive text-left flex items-start gap-2 font-medium"
          >
            <AlertCircle className="size-4 mt-0.5 shrink-0" />
            <span>Missing reset token. Please request a new password reset link.</span>
          </div>
          <Button asChild size="lg" className="w-full max-md:h-11 cursor-pointer">
            <Link href={forgotPasswordHref}>Request reset link</Link>
          </Button>
        </div>
      ) : (
        <>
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
              <label htmlFor="password" className="text-12 font-medium text-foreground">
                New password
              </label>
              <AuthPasswordInput
                id="password"
                placeholder="Min. 8 characters"
                autoComplete="new-password"
                visible={showPassword}
                onToggleVisibility={() => setShowPassword(!showPassword)}
                errorMessage={errors.password?.message}
                errorId="password-error"
                registration={register('password')}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="confirmPassword" className="text-12 font-medium text-foreground">
                Confirm new password
              </label>
              <AuthPasswordInput
                id="confirmPassword"
                placeholder="Confirm new password"
                autoComplete="new-password"
                visible={showConfirmPassword}
                onToggleVisibility={() => setShowConfirmPassword(!showConfirmPassword)}
                errorMessage={errors.confirmPassword?.message}
                errorId="confirm-password-error"
                registration={register('confirmPassword')}
              />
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
              {isPending ? 'Updating...' : 'Set new password'}
            </Button>
          </form>
        </>
      )}
    </AuthShell>
  );
};

export default ResetPasswordPage;
