import React from 'react';
import { SideBar as Sidebar } from '@/features/settings/components/layout/SideBar';

export default function SettingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col lg:flex-row h-full w-full bg-background overflow-hidden relative select-none">
      <React.Suspense
        fallback={
          <div className="w-full h-22 border-b border-border bg-background shrink-0 lg:h-full lg:w-60 lg:border-b-0 lg:border-r lg:bg-transparent" />
        }
      >
        <Sidebar />
      </React.Suspense>
      <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative">
        {children}
      </main>
    </div>
  );
}
