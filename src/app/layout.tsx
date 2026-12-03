import '@/shared/lib/dom-polyfill';
import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { Toaster } from "@/shared/components/ui/sonner";
import '@/shared/styles/globals.css';
import Providers from './providers';

const inter = localFont({
  src: './fonts/InterVariable.woff2',
  weight: '100 900',
  style: 'normal',
  variable: '--font-inter',
  display: 'swap',
});

const ibmPlexMono = localFont({
  src: [
    {
      path: './fonts/IBMPlexMono-400.woff2',
      weight: '400',
      style: 'normal',
    },
    {
      path: './fonts/IBMPlexMono-500.woff2',
      weight: '500',
      style: 'normal',
    },
    {
      path: './fonts/IBMPlexMono-600.woff2',
      weight: '600',
      style: 'normal',
    },
    {
      path: './fonts/IBMPlexMono-700.woff2',
      weight: '700',
      style: 'normal',
    },
  ],
  variable: '--font-ibm-plex-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'Flux',
    template: '%s · Flux',
  },
  description:
    'The all-in-one platform for research teams. Collaborate seamlessly, manage projects efficiently, and accelerate your research workflow with AI-powered tools.',
  keywords:
    'research management, project management, team collaboration, AI assistant, documentation, work item tracking, file storage',
  openGraph: {
    title: 'Flux',
    description:
      'The all-in-one platform for research teams to collaborate and deliver results faster.',
    type: 'website',
  },
  icons: {
    icon: '/Flux.svg',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${ibmPlexMono.variable} font-sans antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script
          id="flux-theme-init"
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('flux-theme')||'system';var d=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme:dark)').matches);if(d){document.documentElement.classList.add('dark')}else{document.documentElement.classList.remove('dark')};var s=localStorage.getItem('flux-ui-scale');if(s==='compact'){document.documentElement.style.fontSize='92%'}else if(s==='comfortable'){document.documentElement.style.fontSize='108%'}}catch(e){}})();`,
          }}
        />
      </head>
      <body
        className="font-sans antialiased bg-background text-foreground min-h-dvh flex flex-col"
        suppressHydrationWarning
      >
        <Toaster />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
