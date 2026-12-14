'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, UserPlus, Loader2, CheckCircle2, LogIn } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useJoinProjectByCode } from '../hooks/use-project-invitations';
import { getErrorMessage } from '@/shared/lib/utils';

interface InviteAcceptPageProps {
  token: string;
}

export function InviteAcceptPage({ token }: InviteAcceptPageProps) {
  const router = useRouter();
  const { user, isLoading: isAuthLoading } = useAuth();
  const joinMutation = useJoinProjectByCode();
  const [isSuccess, setIsSuccess] = useState(false);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
        redirectTimerRef.current = null;
      }
    };
  }, []);

  const handleJoin = async () => {
    if (joinMutation.isPending || isSuccess) return;
    let res: { projectId?: string } | undefined;
    try {
      res = await joinMutation.mutateAsync({ code: token });
    } catch (_err) {
      // Error toast and inline alert state are handled by useJoinProjectByCode
      return;
    }

    setIsSuccess(true);
    redirectTimerRef.current = setTimeout(() => {
      if (res?.projectId) {
        router.replace(`/projects/${res.projectId}`);
      } else {
        router.replace('/home');
      }
    }, 1000);
  };

  if (isAuthLoading) {
    return (
      <main
        className="min-h-dvh w-full flex items-center justify-center bg-background"
        suppressHydrationWarning
      >
        <Loader2 className="size-8 animate-spin motion-reduce:animate-none text-primary shrink-0" />
        <span className="sr-only">Checking authorization...</span>
      </main>
    );
  }

  return (
    <main className="min-h-dvh w-full flex flex-col items-center justify-center bg-background px-4 py-8">
      <div className="w-full max-w-md rounded-lg border border-border bg-card p-5 sm:p-8 text-center space-y-6">
        <div className="size-14 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto border border-primary/20">
          {isSuccess ? (
            <CheckCircle2 className="size-7 shrink-0 text-success" />
          ) : (
            <UserPlus className="size-7 shrink-0" />
          )}
        </div>

        <div className="space-y-2">
          <h1 className="text-18 font-semibold tracking-tight text-foreground">
            {isSuccess ? 'Joined project' : 'Project Invitation'}
          </h1>
          <p className="text-13 text-muted-foreground leading-relaxed">
            {isSuccess
              ? 'You have joined the project. Redirecting...'
              : user
                ? 'You have been invited to join this project. Click below to accept.'
                : 'Sign in or create an account to accept this project invitation.'}
          </p>
        </div>

        {joinMutation.isError && (
          <div
            role="alert"
            className="rounded-md border border-destructive/20 bg-destructive/10 px-3 py-2.5 text-13 text-destructive text-left"
          >
            {getErrorMessage(joinMutation.error) ||
              'Failed to accept invitation. The code may be expired or already used.'}
          </div>
        )}

        {user ? (
          <div className="pt-2 flex flex-col gap-2.5">
            <Button
              onClick={handleJoin}
              disabled={joinMutation.isPending || isSuccess}
              className="w-full h-10 max-md:h-11 gap-2 text-13 font-medium cursor-pointer shadow-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              {joinMutation.isPending ? (
                <Loader2 className="size-4 animate-spin motion-reduce:animate-none shrink-0" />
              ) : isSuccess ? (
                <CheckCircle2 className="size-4 shrink-0 text-primary-foreground" />
              ) : (
                <ArrowRight className="size-4 shrink-0" />
              )}
              <span>{isSuccess ? 'Joined' : 'Accept Invitation'}</span>
            </Button>

            <Button
              variant="ghost"
              onClick={() => router.replace('/home')}
              className="w-full h-8 max-md:h-11 text-12 text-muted-foreground hover:text-foreground cursor-pointer focus-visible:ring-1 focus-visible:ring-ring"
            >
              Back to Workspace
            </Button>
          </div>
        ) : (
          <div className="pt-2 flex flex-col gap-2.5">
            <Button
              asChild
              className="w-full h-10 max-md:h-11 gap-2 text-13 font-medium cursor-pointer shadow-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <Link href={`/login?redirect=${encodeURIComponent(`/invite/${token}`)}`}>
                <LogIn className="size-4 shrink-0" />
                <span>Sign in to accept</span>
              </Link>
            </Button>

            <Button
              asChild
              variant="outline"
              className="w-full h-10 max-md:h-11 gap-2 text-13 font-medium cursor-pointer shadow-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <Link href={`/register?redirect=${encodeURIComponent(`/invite/${token}`)}`}>
                <span>Create an account</span>
              </Link>
            </Button>
          </div>
        )}
      </div>
    </main>
  );
}

export default InviteAcceptPage;
