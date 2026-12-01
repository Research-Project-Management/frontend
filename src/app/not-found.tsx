import Link from 'next/link';
import { ArrowLeft, Home } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { BaseSlabs } from '@/shared/components/ui/PlaneEmptyState';
import { ILLUSTRATION_TOKENS } from '@/shared/components/illustrations';

function NotFoundIsometricIllustration() {
  return (
    <svg
      width="162"
      height="180"
      viewBox="0 0 162 180"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="h-44 w-40 select-none drop-shadow-sm"
      aria-hidden="true"
    >
      <BaseSlabs />

      {/* 3D Isometric Disconnected / Missing Route Monolith */}
      <g>
        {/* Left face */}
        <path
          d="M58 46L81 58V98L58 86V46Z"
          fill={ILLUSTRATION_TOKENS.fill.secondary}
          stroke={ILLUSTRATION_TOKENS.stroke.secondary}
          strokeWidth="0.8"
          strokeLinejoin="round"
        />
        {/* Right face */}
        <path
          d="M104 46L81 58V98L104 86V46Z"
          fill={ILLUSTRATION_TOKENS.fill.tertiary}
          stroke={ILLUSTRATION_TOKENS.stroke.secondary}
          strokeWidth="0.8"
          strokeLinejoin="round"
        />
        {/* Top face */}
        <path
          d="M81 34L104 46L81 58L58 46L81 34Z"
          fill={ILLUSTRATION_TOKENS.fill.primary}
          stroke={ILLUSTRATION_TOKENS.stroke.secondary}
          strokeWidth="0.8"
          strokeLinejoin="round"
        />
        {/* Dashed void/missing-link slot on top */}
        <path
          d="M73 46L81 42L89 46L81 50L73 46Z"
          fill={ILLUSTRATION_TOKENS.fill.quaternary}
          stroke={ILLUSTRATION_TOKENS.stroke.tertiary}
          strokeWidth="0.7"
          strokeDasharray="2 2"
        />
      </g>

      {/* Floating 3D isometric beacon cubes */}
      <g opacity="0.85">
        <path
          d="M36 62L44 66L36 70L28 66L36 62Z"
          fill={ILLUSTRATION_TOKENS.fill.primary}
          stroke={ILLUSTRATION_TOKENS.stroke.secondary}
          strokeWidth="0.7"
        />
        <path
          d="M28 66L36 70V78L28 74V66Z"
          fill={ILLUSTRATION_TOKENS.fill.secondary}
          stroke={ILLUSTRATION_TOKENS.stroke.secondary}
          strokeWidth="0.7"
        />
        <path
          d="M44 66L36 70V78L44 74V66Z"
          fill={ILLUSTRATION_TOKENS.fill.tertiary}
          stroke={ILLUSTRATION_TOKENS.stroke.secondary}
          strokeWidth="0.7"
        />
      </g>

      <g opacity="0.75">
        <path
          d="M126 52L133 55.5L126 59L119 55.5L126 52Z"
          fill={ILLUSTRATION_TOKENS.fill.primary}
          stroke={ILLUSTRATION_TOKENS.stroke.secondary}
          strokeWidth="0.7"
        />
        <path
          d="M119 55.5L126 59V66L119 62.5V55.5Z"
          fill={ILLUSTRATION_TOKENS.fill.secondary}
          stroke={ILLUSTRATION_TOKENS.stroke.secondary}
          strokeWidth="0.7"
        />
        <path
          d="M133 55.5L126 59V66L133 62.5V55.5Z"
          fill={ILLUSTRATION_TOKENS.fill.tertiary}
          stroke={ILLUSTRATION_TOKENS.stroke.secondary}
          strokeWidth="0.7"
        />
      </g>
    </svg>
  );
}

export default function NotFound() {
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-background px-4 py-16 text-center text-foreground">
      {/* Subtle 3D spatial ambient glow */}
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,hsl(var(--primary)/0.08),transparent_58%)]"
        aria-hidden="true"
      />

      <div className="relative z-10 mx-auto flex w-full max-w-md flex-col items-center">
        <div className="mb-4 flex items-center justify-center">
          <NotFoundIsometricIllustration />
        </div>

        <span className="mb-3 inline-flex items-center rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-12 font-medium text-muted-foreground">
          Error 404
        </span>

        <h1 className="text-24 font-semibold tracking-tight text-foreground">
          Page not found
        </h1>

        <p className="mt-2 max-w-sm text-13 leading-relaxed text-muted-foreground">
          The page you&apos;re looking for doesn&apos;t exist, was moved, or the link is no longer valid.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Button asChild>
            <Link href="/home">
              <Home className="mr-1.5 h-4 w-4" />
              Return to workspace
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/projects">
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Browse projects
            </Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
