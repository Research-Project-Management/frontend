import type { ReactNode } from 'react';
import Image from 'next/image';
import {
  FileText,
  FlaskConical,
  CheckSquare,
  Bot,
  BookOpen,
  Users,
} from 'lucide-react';

import Navbar from '../components/navbar';
import Footer from '../components/footer';
import { HeroCta } from '../components/hero-cta';
import { SectionCta } from '../components/section-cta';
import { MotionReveal } from '../components/motion-reveal';

export default function LandingPage() {
  return (
    <div className="min-h-dvh flex flex-col bg-background text-foreground transition-colors duration-150">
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
              <div className="inline-flex h-5 items-center gap-1.5 rounded-sm border border-border bg-card px-1.5 text-11 font-medium text-muted-foreground shadow-none">
                <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                Beta
              </div>

              <h1 className="text-3xl font-semibold leading-tight tracking-tight sm:text-5xl lg:text-6xl text-foreground">
                The workspace for
                <br />
                research teams
              </h1>

              <p className="text-base sm:text-lg text-muted-foreground leading-relaxed max-w-xl mx-auto">
                Coordinate projects, manage literature, track experiments, and
                co-author LaTeX manuscripts in one unified workbench.
              </p>

              <HeroCta />
            </div>

            {/* Screenshot Preview */}
            <div className="mt-12 lg:mt-16 mx-auto max-w-5xl">
              <div className="overflow-hidden rounded-md border border-border bg-card shadow-none">
                <Image
                  src="/screenshot.png"
                  alt="Flux workspace showing project dashboard with kanban board and document editor"
                  width={2490}
                  height={1447}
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
              <p className="text-muted-foreground mt-2.5 text-base sm:text-lg leading-relaxed">
                Five integrated modules linking work items, literature,
                reproducible experiments, LaTeX manuscripts, and verified AI assistance.
              </p>
            </MotionReveal>

            <div className="grid gap-px overflow-hidden rounded-md border border-border bg-border md:grid-cols-2 lg:grid-cols-3 shadow-none">
              <FeatureCard
                icon={<CheckSquare className="size-5 shrink-0" aria-hidden="true" />}
                title="Project management"
                description="Track work items across Kanban, list, table, calendar, and Gantt views with dependency links, drafts, and progress analytics."
              />
              <FeatureCard
                icon={<BookOpen className="size-5 shrink-0" aria-hidden="true" />}
                title="Academic library"
                description="Extract structured PDF metadata, resolve DOIs, sync with Zotero and Mendeley, and read papers with synchronized annotations."
              />
              <FeatureCard
                icon={<FlaskConical className="size-5 shrink-0" aria-hidden="true" />}
                title="Reproducible experiments"
                description="Log runs via REST SDK, compare multi-seed metrics and ablations, manage hyperparameter sweeps, CAS artifacts, and reproducibility capsules."
              />
              <FeatureCard
                icon={<FileText className="size-5 shrink-0" aria-hidden="true" />}
                title="Pages & LaTeX editor"
                description="Write hierarchical notes and multi-file LaTeX manuscripts with CodeMirror 6, lossless Visual Mode, CLSI PDF builds, and SyncTeX."
              />
              <FeatureCard
                icon={<Bot className="size-5 shrink-0" aria-hidden="true" />}
                title="AI research assistant"
                description="Query uploaded literature and project context with source-grounded citations and inline diff proposals you review in place."
              />
              <FeatureCard
                icon={<Users className="size-5 shrink-0" aria-hidden="true" />}
                title="Dual-space collaboration"
                description="Switch cleanly between Personal Space and Project Spaces with CRDT real-time co-authoring, role permissions, and team chat."
              />
            </div>
          </div>
        </section>

        {/* ── How it works ── */}
        <section
          id="how-it-works"
          className="flux-section scroll-mt-14 border-t border-border bg-panel/30"
          aria-labelledby="how-heading"
        >
          <div className="flux-container">
            <MotionReveal className="max-w-2xl mb-12">
              <h2
                id="how-heading"
                className="text-2xl font-semibold tracking-tight sm:text-3xl lg:text-4xl text-foreground"
              >
                From literature to publication
              </h2>
            </MotionReveal>

            <div className="grid lg:grid-cols-3 gap-8 md:gap-12">
              <StepCard
                step="01"
                title="Organize sources & tasks"
                description="Collect papers by DOI or feeds in your Personal Space, structure milestones in Project Space, and align advisors and collaborators."
              />
              <StepCard
                step="02"
                title="Track experiments & write"
                description="Record runs and artifact lineage alongside multi-file LaTeX drafts, linking verified citations and tables directly to team work items."
              />
              <StepCard
                step="03"
                title="Compile & archive"
                description="Build submission-ready PDFs via isolated CLSI workers, package reproducibility capsules, and preserve complete revision history."
              />
            </div>
          </div>
        </section>

        {/* ── Stats ── */}
        <section
          className="flux-section border-t border-border"
          aria-label="Platform statistics"
        >
          <div className="flux-container">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 md:gap-12 py-4">
              <div className="space-y-1">
                <div className="text-3xl sm:text-4xl font-semibold tabular-nums tracking-tight text-foreground font-mono">
                  99.9%
                </div>
                <p className="text-13 font-medium text-muted-foreground">Uptime</p>
              </div>
              <div className="space-y-1">
                <div className="text-3xl sm:text-4xl font-semibold tabular-nums tracking-tight text-foreground font-mono">
                  &lt;1s
                </div>
                <p className="text-13 font-medium text-muted-foreground">Compile time</p>
              </div>
              <div className="space-y-1">
                <div className="text-3xl sm:text-4xl font-semibold tracking-tight text-foreground font-mono">
                  CRDT
                </div>
                <p className="text-13 font-medium text-muted-foreground">Real-time sync</p>
              </div>
              <div className="space-y-1">
                <div className="text-3xl sm:text-4xl font-semibold tabular-nums tracking-tight text-foreground font-mono">
                  2 Spaces
                </div>
                <p className="text-13 font-medium text-muted-foreground">Personal &amp; project</p>
              </div>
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
                Organize literature, track reproducible experiments, and co-author LaTeX manuscripts in one dual-space workbench.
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
    <div className="space-y-3 bg-card p-6 transition-colors hover:bg-muted/40 lg:p-7 relative h-full">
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
