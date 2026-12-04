import type { Metadata } from 'next';
import ClientEditor from '@/features/editor/shell/ClientEditor';

export const metadata: Metadata = { title: 'Editor' };

export default function CanonicalProjectEditorPage() {
  return <ClientEditor />;
}
