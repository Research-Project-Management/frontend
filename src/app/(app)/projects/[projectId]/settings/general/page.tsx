import type { Metadata } from 'next';
import ProjectGeneralPage from '@/features/projects/project-id/settings/pages/GeneralPage';

export const metadata: Metadata = {
  title: 'General Settings',
  description: 'Manage project general settings, identifier, and details.',
};

export default function ProjectGeneralSettingsPage() {
  return <ProjectGeneralPage />;
}
