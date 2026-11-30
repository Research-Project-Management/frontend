'use client';

import React, { useEffect } from 'react';
import {
  MEDIA_QUERY_TABLET,
  subscribeMediaQuery,
} from '@/shared/hooks/use-media-query';
import { ExperimentsSidebar } from '../components/ExperimentsSidebar';
import { ExperimentsTopbar } from '../components/ExperimentsTopbar';
import { ExperimentsContent } from '../components/ExperimentsContent';
import { ExperimentsInspector } from '../components/ExperimentsInspector';
import { ExperimentsModals } from '../components/ExperimentsModals';
import { useExperimentsUIStore } from '../store/experiments-ui.store';
import { ErrorBoundary } from '@/shared/components/ui/error-boundary';

export function ExperimentsPage() {
  const setSidebarOpen = useExperimentsUIStore((s) => s.setSidebarOpen);
  const setInspectorOpen = useExperimentsUIStore((s) => s.setInspectorOpen);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia(MEDIA_QUERY_TABLET).matches
    ) {
      setSidebarOpen(false);
      setInspectorOpen(false);
    }
    return subscribeMediaQuery(MEDIA_QUERY_TABLET, (matches) => {
      if (matches) {
        setSidebarOpen(false);
        setInspectorOpen(false);
      }
    });
  }, [setSidebarOpen, setInspectorOpen]);

  return (
    <div className="flex h-full w-full min-h-0 relative">
      {/* Left Sidebar */}
      <ExperimentsSidebar />

      {/* Main Workspace (Topbar + Data Content) */}
      <div className="flex flex-1 flex-col min-w-0 min-h-0 overflow-hidden">
        <ExperimentsTopbar />
        <div className="flex-1 overflow-hidden min-h-0 relative">
          <ExperimentsContent />
        </div>
      </div>

      {/* Right Inspector Panel */}
      <ErrorBoundary variant="section" featureName="Experiment Run Inspector">
        <ExperimentsInspector />
      </ErrorBoundary>

      {/* Interactive Scientific Modals (Artifact Preview, Log Run, LaTeX Generator) */}
      <ExperimentsModals />
    </div>
  );
}

export default ExperimentsPage;
