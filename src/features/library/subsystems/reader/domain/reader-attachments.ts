/**
 * Attachment capability classification and canonical Reader URL builders.
 */

import type { Item } from '@/features/library/types/core.types';
import {
  asRecord,
  getArrayField,
  getStringField,
  isRecord,
} from '@/features/library/domain/type-guards';
import { resolveCanonicalSpaceId } from '@/shared/lib/space-scope';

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
  contentType?: string;
  filename?: string;
  name?: string;
  title?: string;
  attachmentType?: string;
  type?: string;
  viewerFormat?: string;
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

export function itemCanOpenInReader(
  item: Pick<
    Item,
    'hasFile' | 'attachments' | 'primaryFile' | 'fileUrl' | 'filename' | 'mimeType'
  >,
): boolean {
  const itemFileRecord = item.fileUrl || item.filename || item.mimeType
    ? { fileUrl: item.fileUrl, filename: item.filename, mimeType: item.mimeType }
    : undefined;
  const attachmentRecords = [
    ...(Array.isArray(item.attachments) ? item.attachments : []),
    item.primaryFile,
    itemFileRecord,
  ];
  const hasDescribedAttachment = attachmentRecords.some((attachment) => Boolean(attachment));

  if (attachmentRecords.some((attachment) => classifyAttachmentDescriptor(attachment).canOpenInReader)) {
    return true;
  }

  // Legacy catalog responses only exposed hasFile. Preserve that contract when
  // no attachment metadata was returned, while avoiding attachmentCount-only
  // false positives for bibliography or note attachments.
  return Boolean(item.hasFile) && !hasDescribedAttachment;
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
  const attMime = (rec.mimeType || rec.contentType || '').toLowerCase();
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

function toRawAttachmentItem(value: unknown): RawAttachmentItem | null {
  if (!isRecord(value)) return null;
  return {
    id: getStringField(value, 'id'),
    fileId: getStringField(value, 'fileId'),
    url: getStringField(value, 'url'),
    fileUrl: getStringField(value, 'fileUrl'),
    mimeType: getStringField(value, 'mimeType') || getStringField(value, 'contentType'),
    contentType: getStringField(value, 'contentType'),
    filename: getStringField(value, 'filename'),
    name: getStringField(value, 'name'),
    title: getStringField(value, 'title'),
    attachmentType: getStringField(value, 'attachmentType'),
    type: getStringField(value, 'type'),
    viewerFormat: getStringField(value, 'viewerFormat'),
    linkMode: getStringField(value, 'linkMode'),
  };
}

export function resolveEpubOrSnapshot(
  paper?: Partial<Item> | Record<string, unknown> | null,
  paperUrl?: string | null,
  requestedAttId?: string | null,
  selectedAttachment?: RawAttachmentItem | null,
): EpubOrSnapshotInfo | null {
  if (!paper) return null;
  const rawAtts: RawAttachmentItem[] = (getArrayField(paper, 'attachments') ?? [])
    .map(toRawAttachmentItem)
    .filter((item): item is RawAttachmentItem => item !== null);

  const activeAtt = requestedAttId
    ? rawAtts.find((a) => a.id === requestedAttId)
    : selectedAttachment;

  if (activeAtt) {
    const desc = classifyAttachmentDescriptor(activeAtt);
    if (desc.isPdf) return null;
    if (desc.isEpub || desc.isSnapshot) {
      const attUrl = activeAtt.fileUrl || activeAtt.url || paperUrl || '';
      return attUrl ? { mode: desc.isEpub ? 'epub' : 'snapshot', url: attUrl } : null;
    }
  }

  const primaryFileRec = isRecord(paper) ? asRecord(paper.primaryFile) : null;
  const primaryAtt = toRawAttachmentItem(primaryFileRec);
  const primaryDesc = classifyAttachmentDescriptor(primaryAtt);
  if (primaryDesc.isPdf) return null;
  if (primaryDesc.isEpub || primaryDesc.isSnapshot) {
    const primaryUrl = paperUrl || primaryAtt?.url || '';
    if (primaryUrl) {
      return { mode: primaryDesc.isEpub ? 'epub' : 'snapshot', url: primaryUrl };
    }
  }

  for (const attachment of rawAtts) {
    const desc = classifyAttachmentDescriptor(attachment);
    if (desc.isEpub || desc.isSnapshot) {
      const url = attachment.fileUrl || attachment.url || '';
      if (url) return { mode: desc.isEpub ? 'epub' : 'snapshot', url };
    }
  }

  return null;
}

export function buildReaderPaperUrl(
  itemId: string,
  options?: {
    spaceId?: string | null;
    query?: string | null;
    attachmentId?: string | null;
  },
): string {
  const safeId = encodeURIComponent(itemId);
  const queryParts: string[] = [];
  const spaceId = resolveCanonicalSpaceId(options?.spaceId);
  if (spaceId) queryParts.push(`spaceId=${encodeURIComponent(spaceId)}`);
  if (options?.query) {
    queryParts.push(`q=${encodeURIComponent(options.query)}`);
  }
  if (options?.attachmentId) {
    queryParts.push(`attachmentId=${encodeURIComponent(options.attachmentId)}`);
  }
  const qs = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';
  return `/library/papers/${safeId}${qs}`;
}
