import type { Metadata } from 'next';
import Navbar from '@/features/marketing/components/navbar';
import Footer from '@/features/marketing/components/footer';

export const metadata: Metadata = {
  title: 'Terms of Service — Flux',
  description: 'Terms governing access to and use of the Flux research platform.',
};

export default function TermsOfServicePage() {
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />
      <main className="flex-1 mx-auto w-full max-w-3xl px-6 py-16 space-y-8">
        <header className="space-y-2 border-b border-border pb-6">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Terms of Service
          </h1>
          <p className="text-13 text-muted-foreground">
            Last updated: December 2026
          </p>
        </header>

        <section className="space-y-3">
          <h2 className="text-base font-semibold text-foreground">
            1. Acceptance of Terms
          </h2>
          <p className="text-14 leading-relaxed text-muted-foreground">
            By accessing or using Flux, you agree to be bound by these Terms of Service and our Privacy Policy. If you are using Flux on behalf of a research group or institution, you represent that you have authority to bind that organization.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-base font-semibold text-foreground">
            2. Your Research Content
          </h2>
          <p className="text-14 leading-relaxed text-muted-foreground">
            You retain full ownership of all manuscripts, LaTeX source files, datasets, references, and project records you upload to Flux. You grant Flux only the limited technical license needed to host, compile, and display your content to authorized collaborators.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-base font-semibold text-foreground">
            3. Acceptable Use
          </h2>
          <p className="text-14 leading-relaxed text-muted-foreground">
            You agree not to abuse compute resources, attempt unauthorized access to other users&apos; projects, or upload unlawful or malicious content.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-base font-semibold text-foreground">
            4. Contact
          </h2>
          <p className="text-14 leading-relaxed text-muted-foreground">
            Questions about these terms may be sent to{' '}
            <a
              href="mailto:support@flux.ac.uk"
              className="text-primary hover:underline"
            >
              support@flux.ac.uk
            </a>
            .
          </p>
        </section>
      </main>
      <Footer />
    </div>
  );
}
