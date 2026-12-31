'use client';

import React, { Suspense, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { LibrarySidebar as Sidebar } from '@/features/library/ui/sidebar/LibrarySidebar';
import { useLibraryUIStore } from '@/features/library/core/store/ui.store';
import { useProcessModalStore } from '@/features/library/subsystems/ingestion/core/process-modal.store';
import { ensureLibraryPortsRegistered } from '@/features/library/core/coordinator/ports.bootstrap';
import { APP_EVENTS, onAppEvent } from '@/config/events';

ensureLibraryPortsRegistered();

const LibraryModals = dynamic(
  () => import('@/features/library/ui/modals/LibraryModals').then((m) => m.LibraryModals),
  { ssr: false },
);

function LibraryCommandBridge() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    const offCreate = onAppEvent(APP_EVENTS.OPEN_NEW_LIBRARY_PAPER, () => {
      const state = useLibraryUIStore.getState();
      state.openModal('ADD_BY_IDENTIFIER', { collectionId: state.activeCollectionId ?? undefined });
    });
    const offSidebar = onAppEvent(APP_EVENTS.TOGGLE_LIBRARY_SIDEBAR, () => {
      useLibraryUIStore.getState().toggleSidebar();
    });
    return () => {
      offCreate();
      offSidebar();
    };
  }, []);

  useEffect(() => {
    if (searchParams.get('create') !== '1') return;
    const state = useLibraryUIStore.getState();
    state.openModal('ADD_BY_IDENTIFIER', { collectionId: state.activeCollectionId ?? undefined });
    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.delete('create');
    const nextQuery = nextParams.toString();
    router.replace(nextQuery ? `${pathname}?${nextQuery}` : pathname, { scroll: false });
  }, [pathname, router, searchParams]);

  return null;
}

function LibraryModalsSlot() {
  const activeModal = useLibraryUIStore((s) => s.activeModal);
  const isProcessOpen = useProcessModalStore((s) => s.state.isOpen || s.state.isMinimized);
  if (!activeModal && !isProcessOpen) return null;
  return <LibraryModals />;
}

export function LibraryShellLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isReader = pathname.includes('/library/papers/');

  if (isReader) {
    return (
      <main className="h-full w-full flex-1 min-h-0 relative flex flex-col overflow-hidden">
        <Suspense fallback={null}>
          <LibraryCommandBridge />
        </Suspense>
        {children}
        <LibraryModalsSlot />
      </main>
    );
  }

  return (
    <div className="flex h-full w-full min-h-0 relative">
      <Suspense fallback={null}>
        <LibraryCommandBridge />
      </Suspense>
      <Sidebar />
      <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative">
        {children}
      </main>
      <LibraryModalsSlot />
    </div>
  );
}
