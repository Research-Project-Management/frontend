import React from 'react';
import { LibraryShellLayout } from '@/features/library/ui/pages/LibraryShellLayout';

export default function LibraryLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <LibraryShellLayout>{children}</LibraryShellLayout>;
}
