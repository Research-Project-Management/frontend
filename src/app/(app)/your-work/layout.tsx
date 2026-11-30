'use client';

import React, { useState } from 'react';
import { UserStar, SlidersHorizontal, X } from 'lucide-react';
import NavigationBar from '@/features/projects/your-work/components/layout/NavigationBar';
import ProfileSidebar from '@/features/projects/your-work/components/profile/ProfileSidebar';
import { YourWorkProvider, useYourWorkContext } from '@/features/projects/your-work/context/your-work.context';
import { ItemDetailModal } from '@/features/projects/your-work/components/shared/ItemDetailModal';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/shared/components/ui/sheet';

function YourWorkLayoutContent({ children }: { children: React.ReactNode }) {
  const {
    assigned,
    created,
    subscribed,
    activities,
    projectBreakdown,
    userData,
    selectedProjectId,
    setSelectedProjectId,
    totalCounts,
    selectedWorkItem,
    closeWorkItem,
  } = useYourWorkContext();
  const [profileSheetOpen, setProfileSheetOpen] = useState(false);

  return (
    <div className="h-full flex min-h-0 overflow-hidden bg-background">
      {/* Main Left Column: Header, Tabs, Content */}
      <div className="flex-1 min-w-0 flex flex-col min-h-0 overflow-hidden">
        {/* Top Header */}
        <div
          className="flex items-center justify-between gap-2.5 px-4 sm:px-6 h-11 border-b border-border bg-background shrink-0 select-none"
          style={{ paddingLeft: 'max(1rem, var(--header-offset, 0px))' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <UserStar className="size-4 text-foreground shrink-0" />
            <h1 className="text-13 font-semibold text-foreground tracking-tight truncate">
              Your work
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setProfileSheetOpen(true)}
            aria-label="Profile & filter"
            className="lg:hidden relative inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border border-border bg-background hover:bg-muted text-12 font-medium text-foreground transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden"
          >
            <SlidersHorizontal className="size-3.5 text-foreground shrink-0" />
            <span>Profile &amp; filter</span>
            {selectedProjectId && (
              <span
                className="size-2 rounded-full bg-primary shrink-0"
                aria-hidden="true"
              />
            )}
          </button>
        </div>

        {/* Tabs Bar */}
        <NavigationBar
          counts={{
            assigned: selectedProjectId ? assigned.length : totalCounts.assigned,
            created: selectedProjectId ? created.length : totalCounts.created,
            subscribed: selectedProjectId ? subscribed.length : totalCounts.subscribed,
            activity: selectedProjectId ? activities.length : totalCounts.activity,
          }}
        />

        {/* Tab Content Page */}
        <main className="@container flex-1 min-h-0 overflow-y-auto">
          {children}
        </main>
      </div>

      {/* Right Column: Inline Profile Sidebar on >= 1024px */}
      <ProfileSidebar
        variant="inline"
        userData={userData}
        projects={projectBreakdown}
        selectedProjectId={selectedProjectId}
        onSelectProject={setSelectedProjectId}
      />

      {/* Mobile / Tablet Profile & Filter Drawer (< 1024px) */}
      <Sheet open={profileSheetOpen} onOpenChange={setProfileSheetOpen}>
        <SheetContent
          side="right"
          showCloseButton={false}
          className="p-0 gap-0 w-[min(320px,calc(100vw-2rem))] sm:max-w-[320px] shadow-overlay"
        >
          <SheetTitle className="sr-only">Profile &amp; filter</SheetTitle>
          <SheetDescription className="sr-only">
            View profile summary and filter work items by project.
          </SheetDescription>
          <ProfileSidebar
            variant="sheet"
            userData={userData}
            projects={projectBreakdown}
            selectedProjectId={selectedProjectId}
            onSelectProject={(projectId) => {
              setSelectedProjectId(projectId);
            }}
            headerAction={
              <SheetClose
                aria-label="Close profile drawer"
                className="relative size-7 rounded-md bg-background hover:bg-muted text-foreground border border-border flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden"
              >
                <X className="size-3.5 shrink-0" />
              </SheetClose>
            }
          />
        </SheetContent>
      </Sheet>

      {/* Shared Work Item Detail Dialog */}
      {selectedWorkItem && (
        <ItemDetailModal
          workItemId={selectedWorkItem.workItemId || ''}
          projectId={selectedWorkItem.projectId}
          initialWorkItem={selectedWorkItem.workItem}
          open={Boolean(selectedWorkItem)}
          onOpenChange={(open) => {
            if (!open) closeWorkItem();
          }}
        />
      )}
    </div>
  );
}

export default function YourWorkLayout({ children }: { children: React.ReactNode }) {
  return (
    <YourWorkProvider>
      <YourWorkLayoutContent>{children}</YourWorkLayoutContent>
    </YourWorkProvider>
  );
}
