import { Skeleton } from '@/shared/components/ui/skeleton';

export default function AuthLoading() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-8">
      <div className="mx-auto w-full max-w-sm flex flex-col gap-5">
        <div className="flex flex-col items-center gap-2.5">
          <Skeleton className="size-10 rounded-md" />
          <Skeleton className="h-7 w-40 rounded-md" />
        </div>

        <div className="rounded-md border border-border bg-card p-6 shadow-none flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-4 w-12 rounded-sm" />
            <Skeleton className="h-9 w-full rounded-md" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-4 w-16 rounded-sm" />
            <Skeleton className="h-9 w-full rounded-md" />
          </div>
          <Skeleton className="h-9 w-full rounded-md mt-1" />
        </div>
      </div>
    </main>
  );
}
