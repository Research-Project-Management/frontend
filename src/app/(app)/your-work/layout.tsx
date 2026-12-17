'use client';

import React from 'react';
import { UserStar, ChevronDown, Check } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import NavigationBar from '@/features/projects/your-work/components/layout/NavigationBar';
import { YourWorkProvider, useYourWorkContext } from '@/features/projects/your-work/context/your-work.context';
import { ItemDetailModal } from '@/features/projects/your-work/components/shared/ItemDetailModal';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';

function YourWorkLayoutContent({ children }: { children: React.ReactNode }) {
  const {
    assigned,
    created,
    activities,
    projectBreakdown,
    selectedProjectId,
    selectedProject,
    setSelectedProjectId,
    totalCounts,
    selectedWorkItem,
    closeWorkItem,
  } = useYourWorkContext();

  return (
    <div className="h-full flex min-h-0 overflow-hidden bg-background">
      {/* Main Column: Header, Tabs, Content */}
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

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                aria-label="Filter by project"
                className="py-0 shadow-none inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border border-border bg-background hover:bg-muted text-12 font-medium text-foreground transition-colors shrink-0 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <span className="truncate max-w-[160px]">
                  {selectedProject?.projectName || 'All projects'}
                </span>
                <ChevronDown className="size-3.5 text-muted-foreground shrink-0" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 p-1 rounded-md border border-border bg-popover shadow-overlay">
              <DropdownMenuLabel className="px-2 py-1 text-11 font-medium text-muted-foreground">
                Filter by project
              </DropdownMenuLabel>
              <DropdownMenuItem
                onSelect={() => setSelectedProjectId(null)}
                className="h-7 flex items-center justify-between gap-2 px-2 rounded-md text-12 cursor-pointer"
              >
                <span className="truncate font-medium">All projects</span>
                {!selectedProjectId && <Check className="size-3.5 shrink-0 text-foreground" />}
              </DropdownMenuItem>
              {projectBreakdown.length > 0 && (
                <>
                  <DropdownMenuSeparator className="my-1" />
                  <div className="max-h-64 overflow-y-auto space-y-0.5">
                    {projectBreakdown.map((proj) => {
                      const isSelected = selectedProjectId === proj.projectId;
                      return (
                        <DropdownMenuItem
                          key={proj.projectId}
                          onSelect={() => setSelectedProjectId(proj.projectId)}
                          className="h-7 flex items-center justify-between gap-2 px-2 rounded-md text-12 cursor-pointer"
                        >
                          <span className="truncate">{proj.projectName}</span>
                          {isSelected && <Check className="size-3.5 shrink-0 text-foreground" />}
                        </DropdownMenuItem>
                      );
                    })}
                  </div>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Tabs Bar */}
        <NavigationBar
          counts={{
            assigned: selectedProjectId ? assigned.length : totalCounts.assigned,
            created: selectedProjectId ? created.length : totalCounts.created,
            activity: selectedProjectId ? activities.length : totalCounts.activity,
          }}
        />

        {/* Tab Content Page */}
        <main className="@container flex-1 min-h-0 overflow-y-auto">
          {children}
        </main>
      </div>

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
