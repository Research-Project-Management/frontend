'use client';

/**
 * DetachedPdfViewer.tsx
 *
 * Detached PDF Preview Component (Pop-out Window).
 * Runs full-screen PDF.js viewer in an independent tab/window,
 * linked with the main editor via `detached-preview.bridge.ts`.
 */

import React, { useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  editorCommandBus,
  useWorkspaceStore,
} from '@/features/editor/core';
import { connectDetachedPreviewWindow } from '@/features/editor/core/navigation/detached-preview.bridge';
import { compilerCoordinator } from '../../coordinator/compiler.coordinator';
import { useCompileStore } from '@/features/editor/core/store/compile.store';

const PdfViewer = dynamic(
  () => import('./PdfViewer'),
  { ssr: false }
);

function isSyncTeXMap(
  val: unknown,
): val is NonNullable<Parameters<typeof compilerCoordinator.setSynctexMap>[0]> {
  return Boolean(val && typeof val === 'object');
}

export function DetachedPdfViewer() {
  const params = useParams<{ spaceId?: string; pageId?: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const targetId =
    searchParams?.get('pageId') || params?.pageId || params?.spaceId || '';

  useEffect(() => {
    // This route is the detached viewer endpoint. When opened as a normal
    // same-tab link there is no editor bridge to provide source/content, so
    // redirect to the editor instead of exposing a dead Recompile button.
    if (!window.opener) {
      const editorPath = params.spaceId
        ? `/spaces/${params.spaceId}/writing/${targetId}?file=${targetId}`
        : `/writing/${targetId}?file=${targetId}`;
      router.replace(editorPath);
      return;
    }

    useWorkspaceStore.getState().setPdfDetached(true);
    useCompileStore.getState().setIsViewerPoppedOut(true);

    return connectDetachedPreviewWindow(targetId, {
      onAttachRequested: () => window.close(),
      onCompilerStateSync: (payload) => {
        if (payload.pdfUrl) {
          useCompileStore.getState().setPdfUrl(payload.pdfUrl);
        }
        if (payload.compileStatus) {
          useCompileStore.getState().setCompileStatus(payload.compileStatus);
        }
        if (payload.logs) {
          useCompileStore.getState().setCompileLog(payload.logs);
        }
        if (payload.lastCompiledAt) {
          useCompileStore.getState().setLastCompiledAt(new Date(payload.lastCompiledAt));
        }
        if (isSyncTeXMap(payload.synctexMap)) {
          compilerCoordinator.setSynctexMap(payload.synctexMap);
          editorCommandBus.dispatch({
            type: 'synctex:map-updated',
            map: payload.synctexMap,
          });
        }
      },
    });
  }, [params.spaceId, router, targetId]);

  return (
    <div className="h-screen w-screen overflow-hidden bg-background flex flex-col">
      <PdfViewer />
    </div>
  );
}

export default DetachedPdfViewer;
