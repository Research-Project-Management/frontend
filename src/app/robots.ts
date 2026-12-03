import type { MetadataRoute } from 'next';

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://flux.ac.uk';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/privacy', '/terms', '/login', '/register'],
        disallow: [
          '/home',
          '/onboarding',
          '/projects',
          '/library',
          '/pages',
          '/experiments',
          '/ai',
          '/chat',
          '/settings',
          '/storage',
          '/your-work',
          '/work-items',
          '/milestones',
          '/drafts',
          '/stickies',
          '/api',
        ],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
