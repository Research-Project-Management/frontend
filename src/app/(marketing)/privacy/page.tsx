import type { Metadata } from 'next';
import Navbar from '@/features/marketing/components/navbar';
import Footer from '@/features/marketing/components/footer';

export const metadata: Metadata = {
  title: 'Privacy Policy — Flux',
  description: 'How Flux collects, stores, and protects your research data and account information.',
};

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen flex flex-col bg-canvas text-foreground">
      <Navbar />
      <main className="flex-1 mx-auto w-full max-w-3xl px-6 pt-24 pb-16 sm:pt-28 space-y-8">
        <header className="space-y-2 border-b border-border pb-6">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Privacy Policy
          </h1>
          <p className="text-12 text-muted-foreground">
            Last updated: December 2026
          </p>
        </header>

        <section className="space-y-2.5">
          <h2 className="text-base font-semibold text-foreground">
            1. Information We Collect
          </h2>
          <p className="text-13 leading-relaxed text-foreground/90">
            When you create an account or sign in with Google or GitHub, we collect your name, email address, and profile avatar. When you use Flux, we store the projects, work items, writing documents, experiments, references, and files you explicitly create or upload.
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-base font-semibold text-foreground">
            2. How We Use Your Data
          </h2>
          <p className="text-13 leading-relaxed text-foreground/90">
            Your data is used strictly to provide and improve the Flux research platform, authenticate your sessions, synchronize collaborative edits, and maintain reliable backups. We never sell your personal or research data to third parties.
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-base font-semibold text-foreground">
            3. Security &amp; Retention
          </h2>
          <p className="text-13 leading-relaxed text-foreground/90">
            Sessions are protected using HttpOnly cookies, rotating refresh tokens, and real-time revocation. You may archive, export, or permanently delete your projects and account data at any time.
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-base font-semibold text-foreground">
            4. Contact
          </h2>
          <p className="text-13 leading-relaxed text-foreground/90">
            For privacy questions or data removal requests, contact us at{' '}
            <a
              href="mailto:ngotanthanh72.29@gmail.com"
              className="text-primary hover:underline rounded-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              ngotanthanh72.29@gmail.com
            </a>
            .
          </p>
        </section>
      </main>
      <Footer />
    </div>
  );
}
