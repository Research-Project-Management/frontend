import type { Metadata } from 'next';
import ClientEditor from '@/features/editor/shell/ClientEditor';

export const metadata: Metadata = { title: 'Writing Editor' };

export default function PersonalWritingEditor() {
  return <ClientEditor />;
}
