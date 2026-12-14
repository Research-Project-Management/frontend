'use client';

import { type Sticky, getStickyColorConfig } from '@/features/projects/stickies/types/sticky.types';
import Content, { type StickiesEditorHandle } from "./Content";
import Toolbar from "./Toolbar";
import React, { useState, memo } from "react";
import { GripVertical } from "lucide-react";
import { cn } from "@/shared/lib/utils";

interface CardProps {
  sticky: Sticky;
  onUpdate: (id: string, updates: Partial<Sticky>) => void;
  onDelete: (id: string) => void;
  dragHandleProps?: React.HTMLAttributes<HTMLDivElement>;
  isDragging?: boolean;
  isOverlay?: boolean;
  className?: string;
}

const Card = memo(
  function Card({
    sticky,
    onUpdate,
    onDelete,
    dragHandleProps,
    isDragging,
    isOverlay,
    className,
  }: CardProps) {
    const colorConfig = getStickyColorConfig(sticky?.color);
    const [editor, setEditor] = useState<StickiesEditorHandle | null>(null);
    const [activeModal, setActiveModal] = useState<string | null>(null);

    const topAccentStyle = {
      backgroundColor: colorConfig.bg,
    };
    const isDraggable = Boolean(dragHandleProps);

    return (
      <div
        className={cn(
          "group relative flex flex-col justify-between w-full h-[340px] rounded-lg border border-border overflow-hidden",
          className,
          isDragging
            ? " scale-[1.02] rotate-1 z-30 pointer-events-none"
            : "transition-[box-shadow,background-color,transform] duration-200"
        )}
        style={{ backgroundColor: colorConfig.bg, color: colorConfig.text }}
      >
        {/* Top accent bar + drag handle */}
        <div
          tabIndex={isDraggable ? 0 : undefined}
          className={cn(
            "h-9 shrink-0 flex items-center justify-between px-3.5 select-none",
            isDraggable &&
              "cursor-grab active:cursor-grabbing active:outline-0 focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset",
          )}
          style={topAccentStyle}
          aria-label={isDraggable ? "Drag to move sticky" : undefined}
          aria-roledescription={isDraggable ? "draggable card handle" : undefined}
          {...(isDraggable ? dragHandleProps : undefined)}
        >
          <div className="flex items-center gap-2 flex-1 min-w-0 overflow-hidden">
            <div className="text-12 opacity-50 font-medium">
              {sticky.updatedAt ? new Date(sticky.updatedAt).toLocaleDateString() : ""}
            </div>
          </div>
          {isDraggable && <GripVertical className="size-3.5 opacity-30 shrink-0" />}
        </div>

        {/* Content */}
        <div className="flex-1 min-h-0 min-w-0 overflow-hidden flex flex-col">
          <Content
            sticky={sticky}
            onUpdate={onUpdate}
            onReady={setEditor}
            isOverlay={isOverlay}
            editorClassName="h-full min-h-[100px] min-w-0"
          />
        </div>

        {/* Toolbar */}
        <div className="shrink-0 transition-opacity duration-150">
          <Toolbar
            sticky={sticky}
            onUpdate={onUpdate}
            onDelete={onDelete}
            editor={editor}
            activeModal={activeModal}
            onActiveModalChange={setActiveModal}
          />
        </div>
      </div>
    );
  },
  (prev, next) =>
    prev.sticky === next.sticky &&
    prev.isDragging === next.isDragging &&
    prev.isOverlay === next.isOverlay &&
    prev.className === next.className &&
    prev.onUpdate === next.onUpdate &&
    prev.onDelete === next.onDelete
);

export default Card;
