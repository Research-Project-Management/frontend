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
import { useRegister } from '../hooks/use-register';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';

const RegisterPage = () => {
  const {
    form: {
      register,
      formState: { errors },
    },
    user,
    isAuthLoading,
    showPassword,
    setShowPassword,
    showConfirmPassword,
    setShowConfirmPassword,
    redirectParam,
    isPending,
    error,
    handleOAuthLogin,
    handleSubmit,
  } = useRegister();

  if (isAuthLoading) {
    return <AuthStatusScreen label="Loading session..." />;
  }

  if (user) {
    return <AuthStatusScreen label="Redirecting..." />;
  }

  return (
    <AuthShell
      title="Create your account"
      footer={
        <>
          Already have an account?{' '}
          <Link href={buildAuthRouteHref('/login', redirectParam)} className={AUTH_LINK_CLASS}>
            Sign in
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
          <label htmlFor="name" className="text-12 font-medium text-foreground">
            Full name
          </label>
          <Input
            id="name"
            type="text"
            placeholder="Full name"
            autoComplete="name"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? 'name-error' : undefined}
            className="h-9 rounded-md"
            {...register('name')}
          />
          {errors.name && (
            <p id="name-error" className="text-12 text-destructive">
              {errors.name.message}
            </p>
          )}
        </div>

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
          <label htmlFor="password" className="text-12 font-medium text-foreground">
            Password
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
            Confirm password
          </label>
          <AuthPasswordInput
            id="confirmPassword"
            placeholder="Confirm password"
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
          {isPending ? 'Creating account...' : 'Create account'}
        </Button>
      </form>

      <AuthOAuthSection onOAuthLogin={handleOAuthLogin} />
    </AuthShell>
  );
};

export default RegisterPage;
