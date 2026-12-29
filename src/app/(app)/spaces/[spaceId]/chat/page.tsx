import type { Metadata } from 'next';
import ProjectChatPage from '@/features/projects/project-id/chat/pages/ProjectChatPage';

export const metadata: Metadata = {
  title: 'Chat',
  description: 'Project channels and team discussions.',
};

export default function ProjectChatRoute() {
  return <ProjectChatPage />;
}
