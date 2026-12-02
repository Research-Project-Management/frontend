import type { Metadata } from 'next';
import OnboardingPage from '@/features/onboarding/pages/OnboardingPage';

export const metadata: Metadata = {
  title: 'Quick Setup',
  description: 'Personalize your research profile and choose where to start in Flux.',
};

export default function OnboardingRoute() {
  return <OnboardingPage />;
}
