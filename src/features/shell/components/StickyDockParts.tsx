'use client';

import React, { useState } from 'react';
import { getStickyColorConfig, type Sticky } from '@/features/projects/stickies/types/sticky.types';
import Content, { type StickiesEditorHandle } from '@/features/projects/stickies/components/card/Content';
import Toolbar from '@/features/projects/stickies/components/card/Toolbar';

export const OPEN_STICKIES_MODAL_EVENT = 'flux:open-stickies-modal';

export function emitOpenStickiesModal(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_STICKIES_MODAL_EVENT));
}

export function StickyRailIcon({
  className,
  size = 18,
  ...props
}: React.SVGProps<SVGSVGElement> & { size?: number | string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      <path d="M16 21H6a2.5 2.5 0 0 1-2.5-2.5V5.5A2.5 2.5 0 0 1 6 3h12a2.5 2.5 0 0 1 2.5 2.5v10.5L15.5 21H16Z" />
      <path d="M15 21v-4.5a1 1 0 0 1 1-1h4.5" />
    </svg>
  );
}

export function QuickToolsHubIcon({
  className,
  size = 18,
  ...props
}: React.SVGProps<SVGSVGElement> & { size?: number | string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      <rect x="3" y="3" width="7" height="7" rx="1.75" />
      <rect x="3" y="14" width="7" height="7" rx="1.75" />
      <rect x="14" y="14" width="7" height="7" rx="1.75" />
      <path d="M14 6.5h7M17.5 3v7" />
    </svg>
  );
}

export function EmptyStickiesIllustration({ className = 'size-24' }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <path
        d="M30 20 L56 13 L56 65 L30 72 Z"
        fill="currentColor"
        fillOpacity="0.04"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
        className="text-muted-foreground/30"
      />
      <path
        d="M40 24 L66 17 L66 69 L40 76 Z"
        fill="currentColor"
        fillOpacity="0.06"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
        className="text-muted-foreground/45"
      />
      <g className="text-muted-foreground/75">
        <path
          d="M50 28 L76 21 L76 61 L66 64 L66 73 L50 77 Z"
          fill="var(--background)"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M76 61 L66 64 L76 70 Z"
          fill="currentColor"
          fillOpacity="0.12"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

interface ModalStickyCardProps {
  sticky: Sticky;
  onUpdate: (id: string, updates: Partial<Sticky>) => void;
  onDelete: (id: string) => void;
}

export const ModalStickyCard = React.memo(function ModalStickyCard({
  sticky,
  onUpdate,
  onDelete,
}: ModalStickyCardProps) {
  const [editor, setEditor] = useState<StickiesEditorHandle | null>(null);
  const [activeModal, setActiveModal] = useState<string | null>(null);
  const colorConfig = getStickyColorConfig(sticky?.color);

  return (
    <div
      style={{ backgroundColor: colorConfig.bg, color: colorConfig.text }}
      className="group relative h-[285px] rounded-md border border-border/40 overflow-hidden flex flex-col justify-between"
    >
      <div className="h-6 px-3.5 pt-1.5 flex items-center justify-between select-none shrink-0">
        <span className="text-10 opacity-40 font-mono">
          {sticky.updatedAt ? new Date(sticky.updatedAt).toLocaleDateString() : ''}
        </span>
      </div>

      <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
        <Content
          sticky={sticky}
          onUpdate={onUpdate}
          onReady={setEditor}
          placeholder="Click to type here"
          editorClassName="min-h-[175px] max-h-[210px]"
        />
      </div>

      <div className="shrink-0 border-0">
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
});
