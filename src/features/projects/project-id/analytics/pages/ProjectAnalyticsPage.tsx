'use client';

import React from 'react';
import { BarChart3 } from 'lucide-react';

export function ProjectAnalyticsPage() {
  return (
    <div className="h-full flex flex-col bg-background overflow-hidden">
      <header className="h-11 px-4 border-b border-border flex items-center gap-2 shrink-0 select-none">
        <BarChart3 className="size-4 text-foreground shrink-0" aria-hidden="true" />
        <h1 className="text-14 font-semibold tracking-tight text-foreground">
          Analytics
        </h1>
      </header>

      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
        <div className="size-10 rounded-md border border-border bg-muted/40 flex items-center justify-center mb-3">
          <BarChart3 className="size-5 text-muted-foreground" aria-hidden="true" />
        </div>
        <p className="text-14 font-medium text-foreground">
          Project analytics
        </p>
        <p className="text-12 text-muted-foreground mt-1 max-w-sm">
          This module is being redesigned for research project tracking.
        </p>
      </div>
    </div>
  );
}

export default ProjectAnalyticsPage;
