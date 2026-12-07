/**
 * Attachment capability classification and canonical Reader URL builders.
 */

import type { Item } from '@/features/library/types/core.types';

export interface EpubOrSnapshotInfo {
  mode: 'epub' | 'snapshot';
  url: string;
}

export interface RawAttachmentItem {
  id?: string;
  fileId?: string;
  url?: string;
  fileUrl?: string;
  mimeType?: string;
  filename?: string;
  name?: string;
  title?: string;
  attachmentType?: string;
  type?: string;
  viewerFormat?: 'pdf' | 'epub' | 'snapshot' | string;
  linkMode?: string;
}

export type AttachmentCapabilityKind = 'pdf' | 'epub' | 'snapshot' | 'external_link' | 'file';

export interface AttachmentCapabilityDescriptor {
  kind: AttachmentCapabilityKind;
  isPdf: boolean;
  isEpub: boolean;
  isSnapshot: boolean;
  isExternalLink: boolean;
  canOpenInReader: boolean;
  targetUrl: string;
}

export function classifyAttachmentDescriptor(
  att?: RawAttachmentItem | Record<string, unknown> | null,
  resolvedDownloadUrl?: string,
): AttachmentCapabilityDescriptor {
  if (!att) {
    return {
      kind: 'file',
      isPdf: false,
      isEpub: false,
      isSnapshot: false,
      isExternalLink: false,
      canOpenInReader: false,
      targetUrl: resolvedDownloadUrl || '',
    };
  }
  const rec = att as RawAttachmentItem;
  const attMime = (rec.mimeType || '').toLowerCase();
  const attName = (rec.filename || rec.name || '').toLowerCase();
  const rawUrl = (rec.fileUrl || rec.url || '').trim();
  const attUrlLower = rawUrl.toLowerCase();
  const attType = (rec.attachmentType || rec.type || '').toLowerCase();
  const viewerFmt = (rec.viewerFormat || '').toLowerCase();

  const isPdf =
    viewerFmt === 'pdf' ||
    attType === 'primary_pdf' ||
    attMime === 'application/pdf' ||
    attMime.includes('pdf') ||
    attName.endsWith('.pdf') ||
    /\.pdf(?:$|[?#])/i.test(attUrlLower);

  const isEpub =
    !isPdf &&
    (viewerFmt === 'epub' ||
      attMime.includes('epub') ||
      attName.endsWith('.epub') ||
      /\.epub(?:$|[?#])/i.test(attUrlLower));

  const isSnapshot =
    !isPdf &&
    !isEpub &&
    (viewerFmt === 'snapshot' ||
      attType === 'web_snapshot' ||
      attType === 'snapshot' ||
      attMime === 'text/html' ||
      attMime === 'application/xhtml+xml' ||
      attName.endsWith('.html') ||
      attName.endsWith('.htm'));

  const isExternalLink =
    !isPdf &&
    !isEpub &&
    !isSnapshot &&
    (rec.linkMode === 'linked_url' ||
      (!rec.fileId && Boolean(rawUrl) && /^https?:\/\//i.test(rawUrl)));

  const kind: AttachmentCapabilityKind = isPdf
    ? 'pdf'
    : isEpub
      ? 'epub'
      : isSnapshot
        ? 'snapshot'
        : isExternalLink
          ? 'external_link'
          : 'file';

  const canOpenInReader = isPdf || isEpub || isSnapshot;
  const targetUrl = resolvedDownloadUrl || rawUrl;

  return {
    kind,
    isPdf,
    isEpub,
    isSnapshot,
    isExternalLink,
    canOpenInReader,
    targetUrl,
  };
}

export function resolveEpubOrSnapshot(
  paper?: Partial<Item> | Record<string, unknown> | null,
  paperUrl?: string | null,
  requestedAttId?: string | null,
  selectedAttachment?: RawAttachmentItem | null,
): EpubOrSnapshotInfo | null {
  if (!paper) return null;
  const itemLike = paper as Partial<Item>;
  const rawAtts: RawAttachmentItem[] = Array.isArray(itemLike.attachments)
    ? (itemLike.attachments as RawAttachmentItem[])
    : [];

  const activeAtt = requestedAttId
    ? rawAtts.find((a: RawAttachmentItem) => a.id === requestedAttId)
    : selectedAttachment;

  if (activeAtt) {
    const desc = classifyAttachmentDescriptor(activeAtt);
    if (desc.isPdf) return null;
    if (desc.isEpub || desc.isSnapshot) {
      const attUrl = (activeAtt.fileUrl || activeAtt.url || paperUrl || '') as string;
      return attUrl ? { mode: desc.isEpub ? 'epub' : 'snapshot', url: attUrl } : null;
    }
  }

  const primaryDesc = classifyAttachmentDescriptor(
    itemLike.primaryFile as RawAttachmentItem | null,
  );
  if (primaryDesc.isPdf) return null;
  if (primaryDesc.isEpub || primaryDesc.isSnapshot) {
    const primaryUrl = (paperUrl || itemLike.primaryFile?.url || '') as string;
    if (primaryUrl) {
      return { mode: primaryDesc.isEpub ? 'epub' : 'snapshot', url: primaryUrl };
    }
  }

  for (const attachment of rawAtts) {
    const desc = classifyAttachmentDescriptor(attachment);
    if (desc.isEpub || desc.isSnapshot) {
      const url = (attachment.fileUrl || attachment.url || '') as string;
      if (url) return { mode: desc.isEpub ? 'epub' : 'snapshot', url };
    }
  }

  return null;
}

export function buildReaderPaperUrl(
  itemId: string,
  options?: {
    projectId?: string | null;
    query?: string | null;
    attachmentId?: string | null;
  },
): string {
  const safeId = encodeURIComponent(itemId);
  const queryParts: string[] = [];
  if (
    options?.projectId &&
    options.projectId !== 'user' &&
    options.projectId !== 'me' &&
    options.projectId !== 'personal' &&
    options.projectId !== 'global' &&
    options.projectId !== 'default'
  ) {
    queryParts.push(`projectId=${encodeURIComponent(String(options.projectId))}`);
  }
  if (options?.query) {
    queryParts.push(`q=${encodeURIComponent(String(options.query))}`);
  }
  if (options?.attachmentId) {
    queryParts.push(`attachmentId=${encodeURIComponent(String(options.attachmentId))}`);
  }
  const qs = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';
  return `/library/papers/${safeId}${qs}`;
}
