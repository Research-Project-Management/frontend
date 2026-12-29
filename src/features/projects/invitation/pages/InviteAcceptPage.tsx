'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { UserPlus, Loader2, CheckCircle2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useSpaceStore } from '@/features/shell/store/space.store';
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
    let res: { projectId?: string; spaceId?: string } | undefined;
    try {
      res = await joinMutation.mutateAsync({ code: token });
    } catch (_err) {
      // Error toast and inline alert state are handled by useJoinProjectByCode
      return;
    }

    setIsSuccess(true);
    if (res?.spaceId) {
      useSpaceStore.getState().setProjectSpace({ spaceId: res.spaceId });
    }
    redirectTimerRef.current = setTimeout(() => {
      if (res?.projectId) {
        router.replace(`/spaces/${encodeURIComponent(res.projectId)}/overview`);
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
        <Loader2 className="size-6 animate-spin motion-reduce:animate-none text-muted-foreground shrink-0" />
        <span className="sr-only">Checking authorization...</span>
      </main>
    );
  }

  return (
    <main className="min-h-dvh w-full flex flex-col items-center justify-center bg-background px-4 py-8">
      <div className="w-full max-w-md rounded-md border border-border bg-card p-6 sm:p-8 text-center space-y-6 shadow-none">
        <div className="size-10 rounded-md border border-border bg-background text-foreground flex items-center justify-center mx-auto">
          {isSuccess ? (
            <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden="true" />
          ) : (
            <UserPlus className="size-5 shrink-0" aria-hidden="true" />
          )}
        </div>

        <div className="space-y-2">
          <h1 className="text-18 font-semibold tracking-tight text-foreground">
            {isSuccess ? 'Joined project' : 'Project invitation'}
          </h1>
          <p className="text-13 text-muted-foreground leading-relaxed">
            {isSuccess
              ? 'You have joined the project. Redirecting...'
              : user
                ? 'You have been invited to join this project. Confirm below to accept.'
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
          <div className="pt-1 flex flex-col gap-2">
            <Button
              size="lg"
              onClick={handleJoin}
              disabled={joinMutation.isPending || isSuccess}
              className="w-full max-md:h-11 cursor-pointer shadow-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              {joinMutation.isPending && (
                <Loader2 className="mr-1.5 size-4 animate-spin motion-reduce:animate-none shrink-0" />
              )}
              <span>{isSuccess ? 'Joined' : 'Accept invitation'}</span>
            </Button>

            <Button
              variant="ghost"
              size="lg"
              onClick={() => router.replace('/home')}
              className="w-full max-md:h-11 text-muted-foreground hover:text-foreground cursor-pointer focus-visible:ring-1 focus-visible:ring-ring"
            >
              Back to Personal Space
            </Button>
          </div>
        ) : (
          <div className="pt-1 flex flex-col gap-2">
            <Button
              asChild
              size="lg"
              className="w-full max-md:h-11 cursor-pointer shadow-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <Link href={`/login?redirect=${encodeURIComponent(`/invite/${token}`)}`}>
                Sign in to accept
              </Link>
            </Button>

            <Button
              asChild
              variant="outline"
              size="lg"
              className="w-full max-md:h-11 cursor-pointer shadow-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <Link href={`/register?redirect=${encodeURIComponent(`/invite/${token}`)}`}>
                Create an account
              </Link>
            </Button>
          </div>
        )}
      </div>
    </main>
  );
}

export default InviteAcceptPage;
