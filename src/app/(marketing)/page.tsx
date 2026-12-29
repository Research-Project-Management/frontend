import type { Metadata } from 'next';
import LandingPage from '@/features/marketing/pages/landing-page';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  title: { absolute: 'Flux · Research Management System' },
  description:
    'Coordinate research projects, manage literature, track reproducible experiments, co-author LaTeX manuscripts, and work with a source-grounded AI assistant in one dual-space workbench.',
  openGraph: {
    title: 'Flux · Research Management System',
    description:
      'Projects, literature, reproducible experiments, LaTeX manuscripts, and verified AI assistance in one workbench for academic research teams.',
    type: 'website',
  },
};

export default function Page() {
  return <LandingPage />;
}
