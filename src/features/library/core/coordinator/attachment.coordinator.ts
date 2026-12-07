'use client';

import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { getItemFileUrl, isProjectSpace } from '@/features/library/domain/identifiers';
import { classifyAttachmentDescriptor } from '@/features/library/subsystems/reader/domain/reader';
import { triggerBrowserUrlDownload, openInNewTab } from '@/features/library/core/coordinator/citation.coordinator';
import {
  useAttachments,
  useRenameAttachment,
  useUploadAttachmentMutation,
  resolveAttachmentDownloadUrl,
  resolveAttachmentRawPath,
} from '@/features/library/sdk/queries/attachments.queries';
import { useReResolveItemMetadataMutation } from '@/features/library/sdk/queries/catalog.queries';
import { invalidateReaderDocumentBlob } from '@/features/library/subsystems/reader/sdk/reader.queries';
import { evictWarmObjectUrl } from '@/features/library/subsystems/reader/core/use-reader';
import { warmViewerPool } from '@/features/library/subsystems/reader/domain/tab-pool';
import { useReaderStore } from '@/features/library/subsystems/reader/core/reader.store';
import type {
  Item,
  ItemAttachment,
} from '@/features/library/types/core.types';

interface UseAttachmentCoordinatorParams {
  item: Item;
  spaceId?: string;
  onRegisterAdd?: (trigger: () => void) => void;
}

type AttachmentLike = Omit<ItemAttachment, 'attachmentType'> & {
  attachmentType?: ItemAttachment['attachmentType'] | 'web_snapshot';
  type?: string;
  name?: string;
  fileUrl?: string;
};

const EMPTY_ATTACHMENTS: ItemAttachment[] = [];

function resolveAttachmentUrl(att: AttachmentLike, spaceId?: string): string {
  if (att.fileId) {
    return resolveAttachmentDownloadUrl(att.fileId, spaceId);
  }
  const raw = getItemFileUrl(
    {
      fileUrl: att.fileUrl || att.url,
      url: att.url,
      fileId: att.fileId,
    },
    spaceId,
  );
  return raw ? resolveAttachmentRawPath(raw) : '';
}

export function useAttachmentCoordinator({
  item: paper,
  spaceId,
  onRegisterAdd,
}: UseAttachmentCoordinatorParams) {
  const params = useParams();
  const searchParams = useSearchParams();
  const routeProjectId = typeof params?.projectId === 'string' ? params.projectId : undefined;
  const rawSpaceId = spaceId || paper.projectId || routeProjectId || 'user';

  const {
    setPrimary,
    isSettingPrimary,
    add: addAttachment,
    remove: removeAttachment,
    isDeleting,
  } = useAttachments(rawSpaceId, paper.id || '');
  const uploadAttachmentMutation = useUploadAttachmentMutation(rawSpaceId);
  const renameAttachmentMutation = useRenameAttachment(rawSpaceId);
  const reResolveMetadataMutation = useReResolveItemMetadataMutation(rawSpaceId);

  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [isAddingLink, setIsAddingLink] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState('');
  const [linkTitleInput, setLinkTitleInput] = useState('');
  const [isSubmittingLink, setIsSubmittingLink] = useState(false);
  const [selectedAttachmentId, setSelectedAttachmentId] = useState<string | null>(null);
  const [trackedPaperId, setTrackedPaperId] = useState(paper.id);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isMountedRef = useRef(true);
  const activeItemIdRef = useRef(paper.id);

  if (trackedPaperId !== paper.id) {
    setTrackedPaperId(paper.id);
    setIsAddingLink(false);
    setLinkUrlInput('');
    setLinkTitleInput('');
    setSelectedAttachmentId(null);
  }

  useEffect(() => {
    activeItemIdRef.current = paper.id;
  }, [paper.id]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (onRegisterAdd) {
      onRegisterAdd(() => {
        fileInputRef.current?.click();
      });
    }
  }, [onRegisterAdd]);

  const rawAttachments = paper.attachments || EMPTY_ATTACHMENTS;
  const paperUrl = getItemFileUrl(paper, rawSpaceId);
  const paperFilename = paper.filename;

  const allAttachments = useMemo<AttachmentLike[]>(() => {
    const list = [...(rawAttachments as AttachmentLike[])];
    // Deduplicate by fileId (preferring primary_pdf first) or id
    const seenIds = new Set<string>();
    const seenFileIds = new Set<string>();

    // Sort primary_pdf first so deduplication keeps primary_pdf
    list.sort((a, b) => {
      const aPrimary = a.attachmentType === 'primary_pdf' || a.type === 'primary_pdf' ? 0 : 1;
      const bPrimary = b.attachmentType === 'primary_pdf' || b.type === 'primary_pdf' ? 0 : 1;
      return aPrimary - bPrimary;
    });

    const deduped: AttachmentLike[] = [];
    for (const attachment of list) {
      if (attachment.id && seenIds.has(attachment.id)) continue;
      if (attachment.fileId && seenFileIds.has(attachment.fileId)) continue;
      if (attachment.id) seenIds.add(attachment.id);
      if (attachment.fileId) seenFileIds.add(attachment.fileId);
      deduped.push(attachment);
    }

    return deduped;
  }, [rawAttachments]);

  const primaryAttachment = useMemo(() => {
    return (
      allAttachments.find(
        (attachment) =>
          attachment.attachmentType === 'primary_pdf' ||
          attachment.type === 'primary_pdf' ||
          (paperFilename && (attachment.filename === paperFilename || attachment.name === paperFilename)),
      ) ||
      allAttachments.find((attachment) => classifyAttachmentDescriptor(attachment).isPdf) ||
      null
    );
  }, [allAttachments, paperFilename]);

  const activePreviewAttachment = useMemo(() => {
    if (selectedAttachmentId) {
      const found = allAttachments.find((attachment) => attachment.id === selectedAttachmentId);
      if (found && classifyAttachmentDescriptor(found).isPdf) {
        return found;
      }
    }
    return primaryAttachment;
  }, [selectedAttachmentId, allAttachments, primaryAttachment]);

  const activePreviewUrl = useMemo(() => {
    if (activePreviewAttachment) {
      const resolved = resolveAttachmentUrl(activePreviewAttachment, rawSpaceId);
      if (resolved) return resolved;
    }
    // Only return paperUrl if paper actually has a direct file attachment / resolved file URL
    return paperUrl || '';
  }, [activePreviewAttachment, rawSpaceId, paperUrl]);

  const handleFileSelect = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      const targetItemId = paper.id;
      if (!file || !targetItemId) return;
      try {
        setIsUploadingFile(true);
        const uploaded = await uploadAttachmentMutation.mutateAsync(file);
        if (!isMountedRef.current || activeItemIdRef.current !== targetItemId) return;
        const isFirstPdf =
          file.type === 'application/pdf' &&
          !allAttachments.some((a) => classifyAttachmentDescriptor(a).isPdf);
        await addAttachment({
          itemId: targetItemId,
          fileId: uploaded.fileId,
          filename: uploaded.filename,
          url: uploaded.url,
          size: uploaded.size,
          mimeType: uploaded.mimeType,
          linkMode: 'imported_file',
          attachmentType: isFirstPdf ? 'primary_pdf' : 'supplementary',
        });
      } catch (err: unknown) {
        if (!isMountedRef.current) return;
        toast.error('Failed to attach file', {
          id: 'attachment-op',
          description: err instanceof Error ? err.message : 'Please try again.',
        });
      } finally {
        if (isMountedRef.current) {
          setIsUploadingFile(false);
        }
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    },
    [paper.id, uploadAttachmentMutation, addAttachment, allAttachments],
  );

  const handleOpenLinkForm = useCallback(() => {
    setLinkUrlInput('');
    setLinkTitleInput('');
    setIsAddingLink(true);
  }, []);

  const handleCancelLink = useCallback(() => {
    setIsAddingLink(false);
    setLinkUrlInput('');
    setLinkTitleInput('');
  }, []);

  const handleSubmitLinkAttachment = useCallback(
    async (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      if (!paper.id) return;
      const targetUrl = linkUrlInput.trim();
      if (!targetUrl) return;
      try {
        const parsed = new URL(targetUrl);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          toast.error('Invalid link URL', {
            id: 'attachment-url-err',
            description: 'Only http:// and https:// URLs are allowed.',
          });
          return;
        }
      } catch {
        toast.error('Invalid link URL', {
          id: 'attachment-url-err',
          description: 'Please enter a valid http:// or https:// URL.',
        });
        return;
      }
      const linkTitle = linkTitleInput.trim() || targetUrl;

      try {
        setIsSubmittingLink(true);
        await addAttachment({
          itemId: paper.id,
          filename: linkTitle,
          url: targetUrl,
          size: 0,
          mimeType: 'text/uri-list',
          linkMode: 'linked_url',
          attachmentType: 'other',
        });
        setIsAddingLink(false);
        setLinkUrlInput('');
        setLinkTitleInput('');
      } catch (err: unknown) {
        toast.error('Failed to attach link', {
          id: 'attachment-op',
          description: err instanceof Error ? err.message : 'Please check the URL and try again.',
        });
      } finally {
        setIsSubmittingLink(false);
      }
    },
    [paper.id, linkUrlInput, linkTitleInput, addAttachment],
  );

  const handleOpenReader = useCallback(
    (attachmentId?: string) => {
      if (!paper.id) return;
      const urlParams = new URLSearchParams(searchParams.toString());
      if (attachmentId && allAttachments.length > 1) {
        urlParams.set('attachmentId', attachmentId);
      } else {
        urlParams.delete('attachmentId');
      }
      const projectParam =
        urlParams.get('projectId') ||
        (paper.projectId ? paper.projectId : undefined) ||
        (rawSpaceId && isProjectSpace(rawSpaceId) ? rawSpaceId : undefined);
      if (projectParam && !urlParams.has('projectId')) {
        urlParams.set('projectId', projectParam);
      }
      const qs = urlParams.toString();
      openInNewTab(`/library/papers/${paper.id}${qs ? `?${qs}` : ''}`);
    },
    [paper.id, paper.projectId, rawSpaceId, allAttachments.length, searchParams],
  );

  const handleDownload = useCallback((url: string, filename: string) => {
    triggerBrowserUrlDownload(url, filename);
  }, []);

  const handleSetPrimary = useCallback(
    async (attachmentId: string) => {
      if (!paper.id || !attachmentId) return;
      try {
        await setPrimary(attachmentId);
        setSelectedAttachmentId(attachmentId);
      } catch {
        // Notification handled inside useAttachments
      }
    },
    [paper.id, setPrimary],
  );

  const handleDeleteAttachment = useCallback(
    async (attachmentId: string) => {
      if (!paper.id || !attachmentId) return;
      const targetAtt = allAttachments.find((att) => att.id === attachmentId);
      const targetUrl = targetAtt ? resolveAttachmentUrl(targetAtt, rawSpaceId) : '';
      try {
        await removeAttachment({ attachmentId, itemId: paper.id });
        if (targetUrl) {
          evictWarmObjectUrl(targetUrl, rawSpaceId);
          evictWarmObjectUrl(targetUrl, undefined);
          void invalidateReaderDocumentBlob(targetUrl, { spaceId: rawSpaceId });
        }
        const readerStore = useReaderStore.getState();
        const openTab = readerStore.tabs.find((t) => t.id === paper.id);
        if (openTab && (openTab.attachmentId === attachmentId || openTab.fileUrl === targetUrl)) {
          readerStore.updateTabState(paper.id, { attachmentId: null, fileUrl: undefined });
        }
        const warmEntry = warmViewerPool.peek(paper.id);
        if (warmEntry && (warmEntry.attachmentId === attachmentId || warmEntry.fileUrl === targetUrl)) {
          warmViewerPool.delete(paper.id);
        }
        if (selectedAttachmentId === attachmentId) {
          setSelectedAttachmentId(null);
        }
      } catch {
        // Notification handled inside useAttachments
      }
    },
    [paper.id, allAttachments, rawSpaceId, removeAttachment, selectedAttachmentId],
  );

  const getAttachmentDownloadUrl = useCallback(
    (att: AttachmentLike) => resolveAttachmentUrl(att, rawSpaceId),
    [rawSpaceId],
  );

  return {
    rawSpaceId,
    fileInputRef,
    isUploadingFile,
    handleFileSelect,
    isAddingLink,
    linkUrlInput,
    setLinkUrlInput,
    linkTitleInput,
    setLinkTitleInput,
    isSubmittingLink,
    handleOpenLinkForm,
    handleCancelLink,
    handleSubmitLinkAttachment,
    allAttachments,
    primaryAttachment,
    activePreviewAttachment,
    activePreviewUrl,
    setSelectedAttachmentId,
    getAttachmentDownloadUrl,
    paperUrl,
    handleOpenReader,
    handleDownload,
    isSettingPrimary,
    handleSetPrimary,
    isDeleting,
    handleDeleteAttachment,
    renameAttachmentMutation,
    reResolveMetadataMutation,
  };
}
