'use client';

import { useState, useRef } from 'react';
import { Underline } from 'lucide-react';
import type { AnnotationRect, ReaderDocument, ReaderAnnotation } from '@/features/library/subsystems/reader/types/reader.types';
import {
  getNumberField,
  getStringField,
  type SelectionPageSegment,
} from '@/features/library/subsystems/reader/core/reader.view-model';
import { cn } from '@/shared/lib/utils';
import type { ReaderAnnotationTool } from '@/features/library/subsystems/reader/core/reader.store';
import {
  ANNOTATION_PALETTE_COLORS,
  DEFAULT_ANNOTATION_COLOR,
} from '@/features/library/subsystems/reader/core/reader.view-model';
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from '@/shared/components/ui/tooltip';
import { Button } from '@/shared/components/ui/button';

interface TextSelectionToolbarProps {
  selectedText: string;
  selectedPageNum: number;
  selectedRects: AnnotationRect[];
  selectedPageSegments?: SelectionPageSegment[];
  menuPosition: { top: number; left: number };
  activeColor?: string;
  activeTool?: ReaderAnnotationTool;
  paper?: ReaderDocument;
  visiblePage: number;
  onAnnotate?: (
    selectedText: string,
    pageNumber: number,
    colorHex?: string,
    rects?: AnnotationRect[],
    type?: 'highlight' | 'underline' | 'note' | 'text' | 'rect' | 'area',
    comment?: string,
  ) => Promise<unknown> | void;
  onUpdateAnnotation?: (
    annotationId: string,
    expectedVersion: number | undefined,
    dto: {
      color?: string;
      comment?: string;
      tags?: string[];
      rects?: AnnotationRect[];
      type?: 'highlight' | 'underline';
    },
  ) => Promise<unknown>;
  onSelectColor?: (colorHex: string) => void;
  onSelectTool?: (tool: ReaderAnnotationTool) => void;
  onOpenAnnotationCard?: (createdAnn: ReaderAnnotation, el?: HTMLElement) => void;
  onAskAi?: (selectedText: string, pageNumber?: number) => void;
  onClose: () => void;
}

export function TextSelectionToolbar({
  selectedText,
  selectedPageNum,
  selectedRects,
  selectedPageSegments,
  menuPosition,
  activeColor,
  visiblePage,
  onAnnotate,
  onUpdateAnnotation,
  onSelectColor,
  onSelectTool,
  onAskAi,
  onClose,
}: TextSelectionToolbarProps) {
  const selectionKey = `${selectedText}::${menuPosition.top}::${menuPosition.left}`;
  const [activeSelectionState, setActiveSelectionState] = useState<{
    key: string;
    type: 'highlight' | 'underline' | null;
  }>({ key: selectionKey, type: null });
  const activeTypeState =
    activeSelectionState.key === selectionKey ? activeSelectionState.type : null;
  const createdAnnsRef = useRef<{
    key: string;
    anns: Array<{ id: string; version?: number }>;
  }>({ key: selectionKey, anns: [] });

  const commitTextAnnotation = async (
    colorHex: string,
    type: 'highlight' | 'underline',
  ) => {
    if (!onAnnotate) return;

    const existingAnns =
      createdAnnsRef.current.key === selectionKey ? createdAnnsRef.current.anns : [];
    if (existingAnns.length > 0 && onUpdateAnnotation) {
      const updatedList: Array<{ id: string; version?: number }> = [];
      for (const ann of existingAnns) {
        const updated = await onUpdateAnnotation(ann.id, ann.version, {
          color: colorHex,
          ...(activeTypeState !== type ? { type } : {}),
        });
        const nextVersion = getNumberField(updated, 'version') ?? ann.version;
        updatedList.push({ id: ann.id, version: nextVersion });
      }
      createdAnnsRef.current = { key: selectionKey, anns: updatedList };
      setActiveSelectionState({ key: selectionKey, type });
      return;
    }

    const createdList: Array<{ id: string; version?: number }> = [];
    const recordCreated = (res: unknown) => {
      const createdId = getStringField(res, 'id');
      if (createdId) {
        createdList.push({
          id: createdId,
          version: getNumberField(res, 'version'),
        });
      }
    };

    if (selectedPageSegments && selectedPageSegments.length > 1) {
      for (const seg of selectedPageSegments) {
        recordCreated(
          await onAnnotate(seg.text, seg.pageNum, colorHex, seg.rects, type),
        );
      }
    } else {
      const single = selectedPageSegments?.[0];
      recordCreated(
        await onAnnotate(
          single?.text ?? selectedText,
          single?.pageNum ?? selectedPageNum,
          colorHex,
          single?.rects ?? selectedRects,
          type,
        ),
      );
    }

    createdAnnsRef.current = { key: selectionKey, anns: createdList };
    setActiveSelectionState({ key: selectionKey, type });
    window.getSelection()?.removeAllRanges();
  };

  const effectiveColor = activeColor || DEFAULT_ANNOTATION_COLOR;

  return (
    <div
      className="pdf-floating-selection-menu absolute z-50 flex items-center gap-1 whitespace-nowrap w-max max-w-[calc(100vw-1.5rem)] overflow-x-auto scrollbar-none bg-popover text-popover-foreground p-1 rounded-md border border-border shadow-raised-200 duration-150 select-none animate-in fade-in zoom-in-95 font-sans"
      style={{
        top: `${menuPosition.top}px`,
        left: `${menuPosition.left}px`,
        transform: 'translateX(-50%)',
      }}
      onMouseUp={(e) => e.stopPropagation()}
    >
      {/* 1. All 8 Academic Colors (1-click Highlight) */}
      {onAnnotate && (
        <div className="flex items-center gap-1 px-0.5 shrink-0">
          {ANNOTATION_PALETTE_COLORS.map((c) => {
            const isSelected = activeColor === c.hex;
            return (
              <Tooltip key={c.id}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={`Highlight in ${c.label}`}
                    onClick={async () => {
                      onSelectColor?.(c.hex);
                      await commitTextAnnotation(c.hex, activeTypeState ?? 'highlight');
                    }}
                    className={cn(
                      'size-3.5 rounded-full border border-border transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring relative before:absolute before:-inset-1 md:before:hidden hover:scale-125',
                      isSelected && 'ring-2 ring-primary ring-offset-1 scale-110',
                    )}
                    style={{ backgroundColor: c.hex }}
                  />
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={6} className="text-11">
                  Highlight in {c.label}
                </TooltipContent>
              </Tooltip>
            );
          })}
        </div>
      )}

      {/* 2. Underline */}
      {onAnnotate && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost"
              type="button"
              aria-label="Underline selected text"
              onClick={async () => {
                onSelectTool?.('underline');
                await commitTextAnnotation(effectiveColor, 'underline');
              }}
              className={cn(
                'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-primary/15', 'size-6 rounded-md flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
                activeTypeState === 'underline'
                  ? 'bg-primary/15 text-primary'
                  : 'text-foreground hover:bg-muted',
              )}
            >
              <Underline className="size-3.5" strokeWidth={1.5} />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={6} className="text-11">
            Underline
          </TooltipContent>
        </Tooltip>
      )}

      {/* 3. Ask AI Action */}
      {onAskAi && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost"
              type="button"
              aria-label="Ask AI about selected text"
              onClick={() => {
                onAskAi(selectedText, selectedPageNum || visiblePage);
                onClose();
                window.getSelection()?.removeAllRanges();
              }}
              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-muted size-6 rounded-md flex items-center justify-center cursor-pointer transition-colors text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <img
                src="/Chat.svg"
                alt="AI Assistant"
                className="size-3.5 rounded-full object-cover shrink-0"
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={6} className="text-11">
            Ask AI
          </TooltipContent>
        </Tooltip>
      )}
    </div>
  );
}
