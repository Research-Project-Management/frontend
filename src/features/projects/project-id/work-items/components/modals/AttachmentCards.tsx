'use client';

import React from 'react';
import Link from 'next/link';
import {
  FileText,
  File,
  FileCode,
  FileSpreadsheet,
  FileArchive,
  Image as ImageIcon,
  BookOpen,
  Link2,
  ExternalLink,
  X,
} from 'lucide-react';
import { sanitizeExternalHref } from '@/shared/utils/format';
import type { AttachCenterData } from '@/features/projects/project-id/work-items/types/item.types';
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/lib/utils";

function formatLinkDomain(url: string): string {
  let hostname = url;
  try {
    hostname = new URL(url).hostname.replace(/^www\./, '');
  } catch (_err) {
    // Fallback to raw URL when hostname parsing fails
  }
  return hostname;
}

function renderFileTypeIcon(name?: string, mimeType?: string) {
  const lower = (name || '').toLowerCase();
  const mime = (mimeType || '').toLowerCase();
  if (mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|bmp|ico)$/.test(lower)) {
    return <ImageIcon className="size-3.5 shrink-0" />;
  }
  if (/\.(csv|xlsx?|ods|tsv)$/.test(lower) || mime.includes('spreadsheet')) {
    return <FileSpreadsheet className="size-3.5 shrink-0" />;
  }
  if (/\.(tex|bib|md|py|ts|tsx|js|jsx|json|yaml|yml|sh|sql|cpp|c|h|rs|go)$/.test(lower)) {
    return <FileCode className="size-3.5 shrink-0" />;
  }
  if (/\.(zip|tar|gz|rar|7z)$/.test(lower)) {
    return <FileArchive className="size-3.5 shrink-0" />;
  }
  if (/\.(pdf|docx?|txt|rtf)$/.test(lower) || mime.includes('pdf') || mime.includes('document')) {
    return <FileText className="size-3.5 shrink-0" />;
  }
  return <File className="size-3.5 shrink-0" />;
}

const CARD_CLASS =
  'group flex items-center justify-between gap-2 px-2 h-8 rounded hover:bg-muted/50 transition-colors';
const ICON_TILE_CLASS =
  'flex size-4 shrink-0 items-center justify-center text-muted-foreground';
const ACTIONS_WRAP_CLASS =
  'flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity shrink-0';
const OPEN_ACTION_CLASS =
  'inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors';
const DETACH_ACTION_CLASS =
  'inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-muted transition-colors cursor-pointer';

export interface AttachmentListProps {
  normalized: AttachCenterData;
  projectId?: string;
  isReadOnly: boolean;
  onDetachPage?: (pageId: string) => void;
  onDetachPaper?: (paperId: string) => void;
  onDetachFile?: (attachmentId: string) => void;
  onRemoveAttachment?: (attachmentId: string) => void;
  onDetachLink?: (index: number) => void;
}

export function AttachmentList({
  normalized,
  projectId,
  isReadOnly,
  onDetachPage,
  onDetachPaper,
  onDetachFile,
  onRemoveAttachment,
  onDetachLink,
}: AttachmentListProps) {
  return (
    <div className="divide-y divide-border/50">
      {normalized.pages?.map((page) => {
        const targetPageId =
          (page as { pageId?: string; id?: string }).pageId || page.id || '';
        const pageHref = projectId
          ? `/projects/${projectId}/writing/${targetPageId}`
          : `/writing/${targetPageId}`;
        return (
          <div key={page.id || targetPageId} className={CARD_CLASS}>
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <div className={ICON_TILE_CLASS}>
                <FileText className="size-3.5 shrink-0" />
              </div>
              <Link
                href={pageHref}
                target="_blank"
                className="block min-w-0 flex-1 truncate text-12 font-medium text-foreground leading-snug"
              >
                {page.title || (page as { name?: string }).name || page.slug || 'Untitled page'}
              </Link>
            </div>

            <div className={ACTIONS_WRAP_CLASS}>
              <Link
                href={pageHref}
                target="_blank"
                className={OPEN_ACTION_CLASS}
                title={projectId ? 'Open Page in Project' : 'Open in LaTeX Editor'}
                aria-label={`Open page ${page.title}`}
              >
                <ExternalLink className="size-3.5 shrink-0" />
              </Link>
              {!isReadOnly && (
                <Button
                  type="button"
                  onClick={() => onDetachPage?.(targetPageId)}
                  variant="ghost" className={cn("h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent", DETACH_ACTION_CLASS)}
                  title="Detach Page"
                  aria-label={`Detach page ${page.title}`}
                >
                  <X className="size-3.5 shrink-0" />
                </Button>
              )}
            </div>
          </div>
        );
      })}

      {normalized.papers?.map((paper) => {
        const targetPaperId =
          (paper as { paperId?: string; id?: string }).paperId || paper.id || '';
        const paperHref = paper.doi
          ? `https://doi.org/${paper.doi}`
          : targetPaperId
            ? `/library/papers/${targetPaperId}`
            : null;
        const paperSubtitle =
          [
            paper.citationKey ? `@${paper.citationKey}` : null,
            paper.doi ? `DOI ${paper.doi}` : null,
          ]
            .filter(Boolean)
            .join(' · ') || 'Research paper';

        return (
          <div key={paper.id || targetPaperId} className={CARD_CLASS}>
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <div className={ICON_TILE_CLASS}>
                <BookOpen className="size-3.5 shrink-0" />
              </div>
              <div className="min-w-0 flex-1">
                {paper.doi ? (
                  <a
                    href={`https://doi.org/${paper.doi}`}
                    target="_blank"
                    rel="noreferrer"
                    className="block truncate text-12 font-medium text-foreground hover:underline leading-snug"
                  >
                    {paper.title}
                  </a>
                ) : paperHref ? (
                  <Link
                    href={paperHref}
                    target="_blank"
                    className="block truncate text-12 font-medium text-foreground hover:underline leading-snug"
                  >
                    {paper.title}
                  </Link>
                ) : (
                  <span className="block truncate text-12 font-medium text-foreground leading-snug">
                    {paper.title}
                  </span>
                )}
                <p className="truncate font-mono text-11 text-muted-foreground leading-tight mt-0.5">
                  {paperSubtitle}
                </p>
              </div>
            </div>

            <div className={ACTIONS_WRAP_CLASS}>
              {paper.doi ? (
                <a
                  href={`https://doi.org/${paper.doi}`}
                  target="_blank"
                  rel="noreferrer"
                  className={OPEN_ACTION_CLASS}
                  title="Open DOI resolver"
                  aria-label={`Open DOI for ${paper.title}`}
                >
                  <ExternalLink className="size-3.5 shrink-0" />
                </a>
              ) : targetPaperId ? (
                <Link
                  href={`/library/papers/${targetPaperId}`}
                  target="_blank"
                  className={OPEN_ACTION_CLASS}
                  title="Open in Library"
                  aria-label={`Open ${paper.title} in Library`}
                >
                  <ExternalLink className="size-3.5 shrink-0" />
                </Link>
              ) : null}

              {!isReadOnly && (
                <Button
                  type="button"
                  onClick={() => onDetachPaper?.(targetPaperId)}
                  variant="ghost" className={cn("h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent", DETACH_ACTION_CLASS)}
                  title="Detach Paper"
                  aria-label={`Detach paper ${paper.title}`}
                >
                  <X className="size-3.5 shrink-0" />
                </Button>
              )}
            </div>
          </div>
        );
      })}

      {normalized.files?.map((item) => {
        const safeFileUrl = sanitizeExternalHref(item.url);
        return (
          <div key={item.id || item.url} className={CARD_CLASS}>
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <div className={ICON_TILE_CLASS}>
                {renderFileTypeIcon(item.name, item.type ?? undefined)}
              </div>
              {safeFileUrl ? (
                <a
                  href={safeFileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block min-w-0 flex-1 truncate text-12 font-medium text-foreground leading-snug"
                  title={item.name}
                >
                  {item.name}
                </a>
              ) : (
                <span
                  className="block min-w-0 flex-1 truncate text-12 font-medium text-foreground leading-snug"
                  title={item.name}
                >
                  {item.name}
                </span>
              )}
            </div>

            <div className={ACTIONS_WRAP_CLASS}>
              {safeFileUrl && (
                <a
                  href={safeFileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={OPEN_ACTION_CLASS}
                  title="Open file"
                  aria-label={`Open file ${item.name}`}
                >
                  <ExternalLink className="size-3.5 shrink-0" />
                </a>
              )}
              {!isReadOnly && (
                <Button
                  type="button"
                  onClick={() => {
                    const id = item.id;
                    if (!id) return;
                    if (onDetachFile) onDetachFile(id);
                    else if (onRemoveAttachment) onRemoveAttachment(id);
                  }}
                  variant="ghost" className={cn("h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent", DETACH_ACTION_CLASS)}
                  title="Remove file"
                  aria-label={`Remove file ${item.name}`}
                >
                  <X className="size-3.5 shrink-0" />
                </Button>
              )}
            </div>
          </div>
        );
      })}

      {normalized.links?.map((link, idx) => {
        const safeLinkHref = sanitizeExternalHref(link.url);
        return (
          <div key={`${link.url}-${idx}`} className={CARD_CLASS}>
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <div className={ICON_TILE_CLASS}>
                <Link2 className="size-3.5 shrink-0" />
              </div>
              <div className="min-w-0 flex-1">
                {safeLinkHref ? (
                  <a
                    href={safeLinkHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block truncate text-12 font-medium text-foreground hover:underline leading-snug"
                  >
                    {link.title}
                  </a>
                ) : (
                  <span className="block truncate text-12 font-medium text-muted-foreground leading-snug">
                    {link.title}
                  </span>
                )}
                <p className="truncate text-11 text-muted-foreground leading-tight mt-0.5">
                  {formatLinkDomain(link.url)}
                </p>
              </div>
            </div>

            <div className={ACTIONS_WRAP_CLASS}>
              {safeLinkHref && (
                <a
                  href={safeLinkHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={OPEN_ACTION_CLASS}
                  title="Open Link"
                  aria-label={`Open link ${link.title}`}
                >
                  <ExternalLink className="size-3.5 shrink-0" />
                </a>
              )}
              {!isReadOnly && (
                <Button
                  type="button"
                  onClick={() => onDetachLink?.(idx)}
                  variant="ghost" className={cn("h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent", DETACH_ACTION_CLASS)}
                  title="Remove Link"
                  aria-label={`Remove link ${link.title}`}
                >
                  <X className="size-3.5 shrink-0" />
                </Button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
