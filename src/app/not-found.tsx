import Link from 'next/link';
import { Button } from '@/shared/components/ui/button';

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-16 text-center text-foreground">
      <div className="mx-auto flex w-full max-w-md flex-col items-center gap-3">
        <h1 className="text-24 font-semibold tracking-tight text-foreground">
          404 — Page not found
        </h1>
        <p className="max-w-sm text-13 leading-relaxed text-muted-foreground">
          The requested page does not exist or may have been moved.
        </p>
        <div className="pt-3">
          <Button asChild>
            <Link href="/home">Return to workspace</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
