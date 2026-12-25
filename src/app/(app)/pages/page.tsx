export const dynamic = 'force-dynamic';
import { redirect } from 'next/navigation';

/** Compatibility alias. Writing is the canonical user-facing route. */
export default function LegacyPagesRoute() {
  redirect('/writing');
}
