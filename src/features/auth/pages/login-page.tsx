'use client';

import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import {
  AUTH_LINK_CLASS,
  AuthOAuthSection,
  AuthPasswordInput,
  AuthShell,
  AuthStatusScreen,
  buildAuthRouteHref,
} from '../components/auth-primitives';
import { useLogin } from '../hooks/use-login';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';

const LoginPage = () => {
  const {
    form: {
      register,
      formState: { errors },
    },
    user,
    isAuthLoading,
    showPassword,
    setShowPassword,
    redirectParam,
    isPending,
    error,
    handleOAuthLogin,
    handleSubmit,
  } = useLogin();

  if (isAuthLoading) {
    return <AuthStatusScreen label="Loading session..." />;
  }

  if (user) {
    return <AuthStatusScreen label="Redirecting..." />;
  }

  return (
    <AuthShell
      title="Sign in to Flux"
      footer={
        <>
          Don&apos;t have an account?{' '}
          <Link href={buildAuthRouteHref('/register', redirectParam)} className={AUTH_LINK_CLASS}>
            Sign up
          </Link>
        </>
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

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="password" className="text-12 font-medium text-foreground">
              Password
            </label>
            <Link
              href={buildAuthRouteHref('/forgot-password', redirectParam)}
              className="inline-flex items-center min-h-7 px-1 -mx-1 rounded-sm text-12 text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring transition-colors"
            >
              Forgot password?
            </Link>
          </div>
          <AuthPasswordInput
            id="password"
            placeholder="Enter your password"
            autoComplete="current-password"
            visible={showPassword}
            onToggleVisibility={() => setShowPassword(!showPassword)}
            errorMessage={errors.password?.message}
            errorId="password-error"
            registration={register('password')}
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
          {isPending ? 'Signing in...' : 'Sign in'}
        </Button>
      </form>

      <AuthOAuthSection onOAuthLogin={handleOAuthLogin} />
    </AuthShell>
  );
};

export default LoginPage;
