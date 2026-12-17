import type { Metadata } from 'next';
import { DetachedPdfViewer } from '@/features/editor/subsystems/compiler';

export const metadata: Metadata = { title: 'Writing Preview' };

export default function ProjectWritingPreview() {
  return <DetachedPdfViewer />;
}
