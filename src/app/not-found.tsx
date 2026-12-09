import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { BaseSlabs } from '@/shared/components/ui/WorkspaceEmptyState';
import { ILLUSTRATION_TOKENS } from '@/shared/components/illustrations';

interface IsoBoxSpec {
  id: string;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
}

const ORIGIN_X = 33;
const ORIGIN_Y = 104;
const STEP_U = 8.4;
const STEP_V = 8.4;
const STEP_Z = 8.6;

function iso(x: number, y: number, z: number): string {
  const sx = ORIGIN_X + x * STEP_U + y * STEP_V;
  const sy = ORIGIN_Y - x * (STEP_U / 2) + y * (STEP_V / 2) - z * STEP_Z;
  return `${sx.toFixed(1)},${sy.toFixed(1)}`;
}

function buildDigitFour(ox: number, prefix: string): IsoBoxSpec[] {
  // Ordered back-to-front (decreasing x, then increasing z) for clean isometric occlusion
  return [
    { id: `${prefix}-right`, x0: ox + 2, x1: ox + 3, y0: 0, y1: 1.2, z0: 0, z1: 5 },
    { id: `${prefix}-mid`, x0: ox + 0, x1: ox + 2, y0: 0, y1: 1.2, z0: 1.8, z1: 2.8 },
    { id: `${prefix}-left`, x0: ox + 0, x1: ox + 1, y0: 0, y1: 1.2, z0: 2.8, z1: 5 },
  ];
}

function buildDigitZero(ox: number, prefix: string): IsoBoxSpec[] {
  return [
    { id: `${prefix}-right`, x0: ox + 2, x1: ox + 3, y0: 0, y1: 1.2, z0: 0, z1: 5 },
    { id: `${prefix}-bottom`, x0: ox + 1, x1: ox + 2, y0: 0, y1: 1.2, z0: 0, z1: 1 },
    { id: `${prefix}-top`, x0: ox + 1, x1: ox + 2, y0: 0, y1: 1.2, z0: 4, z1: 5 },
    { id: `${prefix}-left`, x0: ox + 0, x1: ox + 1, y0: 0, y1: 1.2, z0: 0, z1: 5 },
  ];
}

const FOUR_ZERO_FOUR_BOXES: IsoBoxSpec[] = [
  ...buildDigitFour(8, 'd3'),
  ...buildDigitZero(4, 'd2'),
  ...buildDigitFour(0, 'd1'),
];

function IsoBox({ x0, x1, y0, y1, z0, z1 }: IsoBoxSpec) {
  const topFace = `${iso(x0, y0, z1)} ${iso(x1, y0, z1)} ${iso(x1, y1, z1)} ${iso(x0, y1, z1)}`;
  const frontFace = `${iso(x0, y1, z1)} ${iso(x1, y1, z1)} ${iso(x1, y1, z0)} ${iso(x0, y1, z0)}`;
  const leftFace = `${iso(x0, y0, z1)} ${iso(x0, y1, z1)} ${iso(x0, y1, z0)} ${iso(x0, y0, z0)}`;

  return (
    <g strokeLinejoin="round" strokeWidth="0.65">
      <polygon
        points={frontFace}
        fill={ILLUSTRATION_TOKENS.fill.secondary}
        stroke={ILLUSTRATION_TOKENS.stroke.secondary}
      />
      <polygon
        points={leftFace}
        fill={ILLUSTRATION_TOKENS.fill.tertiary}
        stroke={ILLUSTRATION_TOKENS.stroke.secondary}
      />
      <polygon
        points={topFace}
        fill={ILLUSTRATION_TOKENS.fill.primary}
        stroke={ILLUSTRATION_TOKENS.stroke.secondary}
      />
    </g>
  );
}

function NotFoundIsometricIllustration() {
  return (
    <svg
      width="196"
      height="180"
      viewBox="0 0 162 180"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="h-48 w-52 select-none"
      aria-hidden="true"
    >
      <BaseSlabs />

      {/* Subtle grounded shadow under the 3D 404 monoliths */}
      <polygon
        points={`${iso(-0.2, 0.2, 0)} ${iso(11.2, 0.2, 0)} ${iso(11.2, 1.7, 0)} ${iso(-0.2, 1.7, 0)}`}
        fill={ILLUSTRATION_TOKENS.stroke.primary}
        opacity="0.08"
      />

      {/* 3D Isometric "404" blocks */}
      <g>
        {FOUR_ZERO_FOUR_BOXES.map((box) => (
          <IsoBox key={box.id} {...box} />
        ))}
      </g>
    </svg>
  );
}

export default function NotFound() {
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-background px-4 py-16 text-center text-foreground">
      <div className="relative z-10 mx-auto flex w-full max-w-md flex-col items-center">
        <div className="mb-4 flex items-center justify-center">
          <NotFoundIsometricIllustration />
        </div>

        <span className="sr-only">Error 404</span>

        <h1 className="text-24 font-semibold tracking-tight text-foreground">
          Page not found
        </h1>

        <p className="mt-2 max-w-sm text-13 leading-relaxed text-muted-foreground">
          The page you&apos;re looking for doesn&apos;t exist, was moved, or the link is no longer valid.
        </p>

        <div className="mt-6">
          <Button asChild>
            <Link href="/">
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Back to home
            </Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
