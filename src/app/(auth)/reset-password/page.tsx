import type { Metadata } from 'next';
import { Suspense } from 'react';
import ResetPasswordContent from '@/features/auth/pages/reset-password-page';
import AuthLoading from '../loading';

export const metadata: Metadata = {
  title: 'Reset Password',
  description: 'Set a new password for your Flux account',
};

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<AuthLoading />}>
      <ResetPasswordContent />
    </Suspense>
  );
}
