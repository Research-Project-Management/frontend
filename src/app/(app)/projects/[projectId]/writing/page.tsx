import '@/shared/lib/dom-polyfill';
import type { Metadata } from 'next';
import PagesView from '@/features/pages/PagesView';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Writing' };

export default function ProjectWritingRoute() {
  return <PagesView />;
}
