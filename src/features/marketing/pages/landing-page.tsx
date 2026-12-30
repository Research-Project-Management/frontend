import type { ReactNode } from 'react';
import Image from 'next/image';
import {
  FlaskConical,
  LibraryBig,
  PenLine,
  Users,
} from 'lucide-react';
import { AIIcon, ProjectsIcon } from '@/shared/components/icons';

import Navbar from '../components/navbar';
import Footer from '../components/footer';
import { HeroCta } from '../components/hero-cta';
import { SectionCta } from '../components/section-cta';
import { MotionReveal } from '../components/motion-reveal';
import { AuthenticatedHomeRedirect } from '../components/authenticated-home-redirect';

export default function LandingPage() {
  return (
    <div className="min-h-dvh flex flex-col bg-background text-foreground transition-colors duration-150">
      <AuthenticatedHomeRedirect />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-foreground focus:border focus:border-border focus:shadow-overlay"
      >
        Skip to main content
      </a>

      <Navbar />

      <main id="main-content" className="flex-1">
        {/* ── Hero Section (Rendered immediately at opacity: 1 in SSR HTML for instant LCP) ── */}
        <section className="pt-24 pb-14 sm:pt-28 lg:pt-32 lg:pb-20">
          <div className="flux-container">
            <div className="max-w-3xl mx-auto text-center space-y-5">
              <h1 className="text-3xl font-semibold leading-tight tracking-tight sm:text-5xl lg:text-6xl text-foreground">
                The workspace for
                <br />
                research teams
              </h1>

              <p className="text-base sm:text-lg text-muted-foreground leading-relaxed max-w-xl mx-auto">
                Projects, literature, experiments, and LaTeX, all in one
                AI-powered workspace. Built for academic teams to move from
                reading to publication.
              </p>

              <HeroCta />
            </div>

            {/* Screenshot Preview */}
            <div className="mt-12 lg:mt-16 mx-auto max-w-5xl">
              <div className="overflow-hidden rounded-md border border-border bg-card shadow-none">
                <Image
                  src="/hero-preview.png"
                  alt="Flux project workspace showing Kanban board with research work items"
                  width={1440}
                  height={840}
                  priority
                  sizes="(max-width: 1024px) 100vw, 1024px"
                  className="w-full h-auto object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* ── Features ── */}
        <section
          id="features"
          className="flux-section scroll-mt-14 border-t border-border"
          aria-labelledby="features-heading"
        >
          <div className="flux-container">
            <MotionReveal className="max-w-2xl mb-12">
              <h2
                id="features-heading"
                className="text-2xl font-semibold tracking-tight sm:text-3xl lg:text-4xl text-foreground"
              >
                Everything your team needs
              </h2>
            </MotionReveal>

            <div className="overflow-hidden rounded-md border border-border bg-card shadow-none">
              <div className="grid -mr-px -mb-px md:grid-cols-2 lg:grid-cols-3">
              <FeatureCard
                icon={<ProjectsIcon className="size-5 shrink-0" aria-hidden="true" />}
                title="Project management"
                description="Manage work items across Kanban, List, Table, Calendar, and Gantt views, track project progress, and communicate with team members."
              />
              <FeatureCard
                icon={<LibraryBig className="size-5 shrink-0" aria-hidden="true" />}
                title="Library management"
                description="Manage papers with automated PDF and DOI metadata extraction, export citations, and annotate PDFs in the paper reader."
              />
              <FeatureCard
                icon={<FlaskConical className="size-5 shrink-0" aria-hidden="true" />}
                title="Experiment management"
                description="Track experiment runs with versioned artifacts, compare metrics across runs, and export LaTeX tables with reproducibility capsules."
              />
              <FeatureCard
                icon={<PenLine className="size-5 shrink-0" aria-hidden="true" />}
                title="Writing management"
                description="Write academic papers with a LaTeX editor, compile live PDF previews, and collaborate in real time."
              />
              <FeatureCard
                icon={<AIIcon className="size-5 shrink-0" aria-hidden="true" />}
                title="AI research assistant"
                description="Get answers with citations from your library and the web, manage projects and experiments, and apply edits inside your LaTeX draft."
              />
              <FeatureCard
                icon={<Users className="size-5 shrink-0" aria-hidden="true" />}
                title="Real-time collaboration"
                description="Co-author LaTeX documents in real time, manage member roles and permissions, and communicate with your team in one workspace."
              />
              </div>
            </div>
          </div>
        </section>

        {/* ── How it works ── */}
        <section
          id="how-it-works"
          className="flux-section scroll-mt-14 border-t border-border"
          aria-labelledby="how-heading"
        >
          <div className="flux-container">
            <MotionReveal className="max-w-2xl mb-12">
              <h2
                id="how-heading"
                className="text-2xl font-semibold tracking-tight sm:text-3xl lg:text-4xl text-foreground"
              >
                How it works
              </h2>
            </MotionReveal>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10">
              <StepCard
                step="01"
                title="Plan"
                description="Create a project, organize tasks across Kanban or Gantt views, and assign roles to your team."
              />
              <StepCard
                step="02"
                title="Read"
                description="Import papers by PDF or DOI, annotate in the reader, and ask AI for answers with citations."
              />
              <StepCard
                step="03"
                title="Experiment"
                description="Log runs with versioned artifacts, compare metrics across experiments, and export result tables."
              />
              <StepCard
                step="04"
                title="Write"
                description="Co-author LaTeX manuscripts in real time, compile live PDF previews, and apply AI edits in place."
              />
            </div>
          </div>
        </section>

        {/* ── Ready to start CTA ── */}
        <section
          className="flux-section border-t border-border"
          aria-labelledby="cta-heading"
        >
          <div className="flux-container">
            <MotionReveal className="max-w-2xl mx-auto text-center space-y-5 rounded-md border border-border bg-card p-6 sm:p-10 shadow-none">
              <h2
                id="cta-heading"
                className="text-2xl font-semibold tracking-tight sm:text-3xl text-foreground"
              >
                Ready to start?
              </h2>
              <p className="text-base text-muted-foreground max-w-lg mx-auto leading-relaxed">
                Manage projects, organize literature, track experiments, and
                write LaTeX manuscripts in one AI-powered workspace.
              </p>
              <SectionCta />
            </MotionReveal>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="space-y-3 border-r border-b border-border bg-card p-6 transition-colors hover:bg-muted/40 lg:p-7 relative h-full">
      <div className="inline-flex text-foreground">{icon}</div>
      <h3 className="text-14 font-semibold text-foreground tracking-tight">{title}</h3>
      <p className="text-13 text-muted-foreground leading-relaxed">{description}</p>
    </div>
  );
}

function StepCard({
  step,
  title,
  description,
}: {
  step: string;
  title: string;
  description: string;
}) {
  return (
    <div className="space-y-3">
      <span className="font-mono text-12 font-medium text-muted-foreground tracking-wider">
        {step}
      </span>
      <h3 className="text-base font-semibold text-foreground tracking-tight">{title}</h3>
      <p className="text-13 text-muted-foreground leading-relaxed">{description}</p>
    </div>
  );
}
