"use client";

import dynamic from "next/dynamic";
import { cn } from "@/shared/lib/utils";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { AllReferencesStackIllustration } from "@/features/library/ui/primitives/LibraryIllustrations";
import { Skeleton } from "@/shared/components/ui/skeleton";
import type { ReaderTab } from "@/features/library/subsystems/reader/core/reader.store";
import type {
  resolveEpubOrSnapshot,
  WarmViewerPoolItem,
} from "@/features/library/subsystems/reader/core/reader.view-model";
import type {
  PdfOutlineItem,
  ReaderDocument,
  ReaderNavigationTarget,
} from "@/features/library/subsystems/reader/types/reader.types";
import type { ViewerProps } from "@/features/library/subsystems/reader/ui/viewer/PdfViewer";
import type { EpubAndSnapshotViewerProps } from "@/features/library/subsystems/reader/ui/viewer/EpubAndSnapshotViewer";

const Viewer = dynamic<ViewerProps>(
  () => import("@/features/library/subsystems/reader/ui/viewer/PdfViewer"),
  {
    ssr: false,
    loading: () => (
      <div className="flex-1 flex items-center justify-center overflow-auto p-4 bg-muted">
        <div className="flex flex-col gap-3 p-8 bg-canvas border border-border rounded-md select-none w-[calc(100vw-1.5rem)] sm:w-[600px] h-[848px] max-h-[85dvh]">
          <Skeleton className="h-4 w-3/4 rounded-sm mb-4" />
          <Skeleton className="h-2.5 w-1/2 rounded-sm mb-6" />
          <div className="space-y-2 flex-1">
            {[100, 100, 92, 100, 80].map((w, i) => (
              <Skeleton key={i} className="h-2 rounded-sm" style={{ width: `${w}%` }} />
            ))}
          </div>
        </div>
      </div>
    ),
  },
);

const EpubAndSnapshotViewer = dynamic<EpubAndSnapshotViewerProps>(
  () => import("@/features/library/subsystems/reader/ui/viewer/EpubAndSnapshotViewer"),
  { ssr: false },
);

export interface ReaderMainCanvasProps {
  isLoadingPapers: boolean;
  paper: ReaderDocument | null;
  paperUrl: string | null | undefined;
  invalidAttachmentId?: string | null;
  epubOrSnapshotInfo: ReturnType<typeof resolveEpubOrSnapshot>;
  spaceId: string;
  themeMode: "normal" | "sepia" | "dark" | "invert";
  zoom: number;
  activeColor: string;
  onSelectColor: (color: string) => void;
  annotations: NonNullable<ViewerProps["annotations"]>;
  onOutlineLoad: (outline: PdfOutlineItem[]) => void;
  targetPage: ReaderNavigationTarget | null;
  onVisiblePageChange: (page: number) => void;
  onTotalPagesChange: (total: number) => void;
  onAddToNote: ViewerProps["onAddToNote"];
  onAskAi: ViewerProps["onAskAi"];
  onAnnotate: ViewerProps["onAnnotate"] & EpubAndSnapshotViewerProps["onAnnotate"];
  onUpdateAnnotation: ViewerProps["onUpdateAnnotation"];
  onDeleteAnnotation: ViewerProps["onDeleteAnnotation"];
  onEpubPageChange: (curr: number, total: number) => void;
  isSearchOpen: boolean;
  onCloseSearch: () => void;
  initialSearchQuery?: string;
  splitMode: "none" | "horizontal" | "vertical";
  sharedViewerProps: ViewerProps;
  baseViewerProps: ViewerProps;
  sharedPdfDocument: unknown;
  onDocumentLoad: (doc: unknown) => void;
  onOpenInSplitView: (page: number) => void;
  secondaryPage: number;
  onSecondaryVisiblePageChange: (page: number) => void;
  secondaryScrollRequest: ReaderNavigationTarget | null;
  onSecondaryNavigateToPage: (page: number) => void;
  standbyViewers: WarmViewerPoolItem[];
  effectiveTabId: string | null | undefined;
  tabs: ReaderTab[];
  onBackToLibrary?: () => void;
}

export function ReaderMainCanvas({
  isLoadingPapers,
  paper,
  paperUrl,
  invalidAttachmentId,
  epubOrSnapshotInfo,
  spaceId,
  themeMode,
  zoom,
  activeColor,
  onSelectColor,
  annotations,
  onOutlineLoad,
  targetPage,
  onVisiblePageChange,
  onTotalPagesChange,
  onAddToNote,
  onAskAi,
  onAnnotate,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onEpubPageChange,
  isSearchOpen,
  onCloseSearch,
  initialSearchQuery,
  splitMode,
  sharedViewerProps,
  baseViewerProps,
  sharedPdfDocument,
  onDocumentLoad,
  onOpenInSplitView,
  secondaryPage,
  onSecondaryVisiblePageChange,
  secondaryScrollRequest,
  onSecondaryNavigateToPage,
  standbyViewers,
  effectiveTabId,
  tabs,
  onBackToLibrary,
}: ReaderMainCanvasProps) {
  return (
    <main className="flex h-full min-w-0 flex-1 flex-col overflow-hidden relative">
      {isLoadingPapers ? (
        <div className="flex-1 flex items-center justify-center overflow-hidden p-4 bg-muted">
          <div className="flex flex-col gap-3 p-8 bg-canvas border border-border rounded-md select-none w-[calc(100vw-1.5rem)] sm:w-[600px] h-[848px] max-h-[85dvh]">
            <Skeleton className="h-5 w-3/4 rounded-sm mb-3" />
            <Skeleton className="h-3 w-1/2 rounded-sm mb-6" />
            <div className="space-y-2.5 flex-1">
              {[100, 100, 92, 100, 80, 96, 88, 70].map((w, i) => (
                <Skeleton key={i} className="h-2.5 rounded-sm" style={{ width: `${w}%` }} />
              ))}
            </div>
          </div>
        </div>
      ) : invalidAttachmentId ? (
        <EmptyState
          illustration={AllReferencesStackIllustration}
          title="Attachment not found"
          description="The requested file is no longer available for this document. Select another file from the Library."
        />
      ) : !paper ? (
        <EmptyState
          illustration={AllReferencesStackIllustration}
          title="Document not found"
          description="This paper may have been removed, moved to another space, or you may not have permission to open it."
        />
      ) : epubOrSnapshotInfo ? (
        <EpubAndSnapshotViewer
          url={epubOrSnapshotInfo.url}
          mode={epubOrSnapshotInfo.mode}
          spaceId={spaceId}
          title={paper.title}
          sourceUrl={paper.url ?? undefined}
          themeMode={themeMode}
          zoom={zoom}
          activeColor={activeColor}
          onSelectColor={onSelectColor}
          annotations={annotations}
          onOutlineLoad={onOutlineLoad}
          targetPage={targetPage}
          onVisiblePageChange={onVisiblePageChange}
          onAddToNote={onAddToNote}
          onAskAi={onAskAi}
          onAnnotate={onAnnotate}
          onUpdateAnnotation={onUpdateAnnotation}
          onDeleteAnnotation={onDeleteAnnotation}
          onPageChange={onEpubPageChange}
          isSearchOpen={isSearchOpen}
          onCloseSearch={onCloseSearch}
          initialSearchQuery={initialSearchQuery}
        />
      ) : paperUrl ? (
        splitMode === "none" ? (
          <Viewer
            {...sharedViewerProps}
            targetPage={targetPage}
            onVisiblePageChange={onVisiblePageChange}
            onTotalPagesChange={onTotalPagesChange}
            onOutlineLoad={onOutlineLoad}
            onDocumentLoad={onDocumentLoad}
            onOpenInSplitView={onOpenInSplitView}
            isSearchOpen={isSearchOpen}
            onCloseSearch={onCloseSearch}
            initialSearchQuery={initialSearchQuery}
          />
        ) : (
          <div
            className={cn(
              "flex-1 flex min-w-0 min-h-0 overflow-hidden",
              splitMode === "vertical"
                ? "flex-row divide-x divide-border"
                : "flex-col divide-y divide-border",
            )}
          >
            <div className="flex-1 min-w-0 min-h-0 overflow-hidden relative">
              <Viewer
                {...sharedViewerProps}
                targetPage={targetPage}
                onVisiblePageChange={onVisiblePageChange}
                onTotalPagesChange={onTotalPagesChange}
                onOutlineLoad={onOutlineLoad}
                onDocumentLoad={onDocumentLoad}
                onOpenInSplitView={onOpenInSplitView}
                isSearchOpen={isSearchOpen}
                onCloseSearch={onCloseSearch}
                initialSearchQuery={initialSearchQuery}
              />
            </div>
            <div
              className="flex-1 min-w-0 min-h-0 h-full overflow-hidden relative"
              data-secondary-page={secondaryPage}
            >
              <Viewer
                {...baseViewerProps}
                sharedPdfDocument={sharedPdfDocument}
                targetPage={secondaryScrollRequest}
                onVisiblePageChange={onSecondaryVisiblePageChange}
                onNavigateWithHistory={onSecondaryNavigateToPage}
                onOpenInSplitView={onOpenInSplitView}
                isSearchOpen={false}
              />
            </div>
          </div>
        )
      ) : (
        <EmptyState
          variant="document"
          title={paper.title || "Paper Reference"}
          description="No local PDF, EPUB, or Web Snapshot attached to this entry. You can review metadata and notes in the inspector panel, or upload a PDF file."
        />
      )}

      {standbyViewers
        .filter(
          (item) =>
            item.paperId !== effectiveTabId &&
            Boolean(item.blobUrl) &&
            tabs.some((t) => t.id === item.paperId),
        )
        .map((item) => {
          const standbyTab = tabs.find((t) => t.id === item.paperId);
          return (
            <Viewer
              key={`standby-${item.paperId}`}
              isSuspended={true}
              blobUrl={item.blobUrl ?? null}
              isLoading={false}
              error={null}
              attachmentId={item.attachmentId ?? undefined}
              spaceId={item.spaceId}
              zoom={standbyTab?.zoom ?? 1}
              rotation={standbyTab?.rotation ?? 0}
              themeMode={standbyTab?.theme ?? "normal"}
              viewMode={standbyTab?.viewMode ?? "continuous"}
              fitMode={standbyTab?.fitMode ?? "fit-width"}
              initialScrollTop={standbyTab?.scrollTop ?? item.scrollTop}
            />
          );
        })}
    </main>
  );
}
