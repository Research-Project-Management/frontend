'use client';

import React, { useState } from 'react';
import { IconPicker, ProjectAvatar } from '@/shared/components/icons';
import { CoverModal } from '@/shared/components/ui/cover-modal';
import { Button } from "@/shared/components/ui/button";

interface GeneralBannerProps {
  name: string;
  identifier: string;
  avatar: string | null;
  cover?: string | null;
  isArchived?: boolean;
  isUploading: boolean;
  canEdit?: boolean;
  onSelectAvatar: (value: string) => void;
  onSelectCover: (coverUrl: string) => void;
  onUploadCustomCover: (file: File) => Promise<void>;
}

export function GeneralBanner({
  name,
  identifier,
  avatar,
  cover,
  isArchived = false,
  isUploading,
  canEdit = true,
  onSelectAvatar,
  onSelectCover,
  onUploadCustomCover,
}: GeneralBannerProps) {
  const [failedCoverUrl, setFailedCoverUrl] = useState<string | null>(null);
  const displayId = identifier.trim() || (name ? name.slice(0, 3).toUpperCase() : 'PRJ');
  const hasValidCover = Boolean(cover && cover !== failedCoverUrl);

  return (
    <div className="relative w-full h-44 sm:h-48 rounded-lg border border-border overflow-hidden bg-zinc-900 flex flex-col justify-end p-4 sm:p-5">
      {/* Cover Image or Rich Dark Atmospheric Fallback */}
      {hasValidCover ? (
        <img
          src={cover!}
          alt=""
          onError={() => setFailedCoverUrl(cover ?? null)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(120% 140% at 85% 15%, rgba(56, 189, 248, 0.22) 0%, rgba(15, 23, 42, 0.92) 55%, rgba(9, 9, 11, 1) 100%)',
          }}
        />
      )}

      {/* Contrast Scrim */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent pointer-events-none" />

      {/* Bottom Overlay Row */}
      <div className="relative z-10 flex items-end justify-between gap-4 flex-wrap sm:flex-nowrap">
        <div className="flex items-center gap-3.5 min-w-0">
          <IconPicker currentValue={avatar} onSelect={onSelectAvatar}>
            <Button variant="ghost"
              type="button"
              disabled={!canEdit}
              aria-label="Change project icon"
              title="Change icon"
              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-0 hover:bg-transparent cursor-pointer group relative block shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1.5 md:before:hidden"
            >
              <div className="size-12 rounded-lg border border-white/15 bg-white/15 backdrop-blur-md flex items-center justify-center overflow-hidden">
                <ProjectAvatar avatar={avatar} name={name} size="xl" />
              </div>
              <div className="absolute inset-0 rounded-lg bg-black/50 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity flex items-center justify-center text-11 text-white font-medium">
                Edit
              </div>
            </Button>
          </IconPicker>

          <div className="min-w-0 text-white">
            <h2 className="text-16 font-semibold truncate leading-tight tracking-tight">
              {name || 'Untitled project'}
            </h2>
            <p className="text-12 text-white/80 font-medium mt-0.5 tracking-wide truncate">
              <span className="font-mono">{displayId}</span>
              {isArchived && <span> · Archived</span>}
            </p>
          </div>
        </div>

        <CoverModal
          currentCover={cover}
          onSelectCover={onSelectCover}
          onUploadCustomCover={onUploadCustomCover}
          isUploading={isUploading}
        >
          <Button
            type="button"
            disabled={!canEdit || isUploading}
            variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-3 text-inherit hover:bg-transparent justify-start relative h-7 px-3 rounded-md bg-white/95 hover:bg-white text-zinc-900 text-12 font-medium flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0 before:absolute before:-inset-1 md:before:hidden"
          >
            <span>Change cover</span>
          </Button>
        </CoverModal>
      </div>
    </div>
  );
}
