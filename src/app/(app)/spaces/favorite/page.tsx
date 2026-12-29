export const dynamic = 'force-dynamic';
import type { Metadata } from 'next';
import FavoritesPage from '@/features/projects/favorite/pages/FavoritesPage';

export const metadata: Metadata = {
  title: 'Favorite Projects',
  description: 'Quick access to your starred research projects.',
};

export default function FavoriteProjectsRoute() {
  return <FavoritesPage />;
}
