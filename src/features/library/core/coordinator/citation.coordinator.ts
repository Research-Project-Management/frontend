import { useEffect, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import { logger } from '@/shared/lib/logger';
import { copyToClipboard } from '@/shared/lib/utils';
import { buildReaderPaperUrl } from '@/features/library/subsystems/reader/domain/reader';
import { useLibraryUIStore } from '@/features/library/core/store/ui.store';
import {
  formatCitationItem,
  batchFormatCitations,
  exportLibraryBibliography,
  useCitationStyles,
  useCslCitation,
  useSearchCslStyles,
  useExportItemCitationQuery,
} from '@/features/library/sdk/queries/citations.queries';
import { useBatchRenameAttachmentsMutation } from '@/features/library/sdk/queries/attachments.queries';
import type { Item, CslStyle } from '@/features/library/types/core.types';
import { getRecordField, getStringField } from '@/features/library/domain/type-guards';
import { isItemRetracted } from '@/features/library/domain/system-views.policy';
import { chunkUniqueIds } from '@/features/library/sdk/queries/cache-patcher.queries';
import { normalizeCitationStyleId } from '@/features/library/domain/citations';
import { useOnboardingPreferences } from '@/features/onboarding/hooks/use-onboarding-preferences';
import { isInputOrModalFocused } from './shortcuts.coordinator';
import {
  copyWithToastHelper,
  triggerBrowserTextDownload,
  triggerBrowserUrlDownload,
  openInNewTab,
} from './browser-io.helper';

export {
  copyToClipboard,
  buildReaderPaperUrl,
  normalizeCitationStyleId,
  copyWithToastHelper,
  triggerBrowserTextDownload,
  triggerBrowserUrlDownload,
  openInNewTab,
  useBatchRenameAttachmentsMutation,
  useCitationStyles,
  useCslCitation,
  useSearchCslStyles,
  useExportItemCitationQuery,
};

/**
 * Stateless Citation & Bibliography Export Application Service.
 *
 * Delegates all citation formatting and BibTeX synthesis strictly to the
 * authoritative Backend Library Services (`CitationService` and
 * `ExportsService`), handling retraction safety alerts, clipboard
 * feedback, and browser file downloads on the client.
 */

type ExportFormatType = 'bibtex' | 'ris' | 'csl_json' | 'csv' | 'markdown';

const EXPORT_FORMAT_EXTENSION_MAP: Record<ExportFormatType, string> = {
  bibtex: 'bib',
  ris: 'ris',
  csl_json: 'json',
  csv: 'csv',
  markdown: 'md',
};

async function formatBibliographyForIds(
  spaceId: string | undefined,
  itemIds: string[],
  style: CslStyle,
  preferSingleEndpoint: boolean = false,
): Promise<string> {
  if (preferSingleEndpoint && itemIds.length === 1) {
    const res = await formatCitationItem(spaceId, itemIds[0], style);
    return res.bibliography || res.inText || '';
  }
  const chunks = chunkUniqueIds(itemIds, 100);
  if (chunks.length === 0) return '';
  const parts: string[] = [];
  for (const chunk of chunks) {
    const res = await batchFormatCitations(spaceId, chunk, style);
    const text =
      res.bibliographyText ||
      res.citations
        .map((c) => c.citation?.bibliography)
        .filter(Boolean)
        .join('\n\n');
    if (text) parts.push(text);
  }
  return parts.join('\n\n');
}

async function formatInTextForIds(
  spaceId: string | undefined,
  itemIds: string[],
  style: CslStyle,
  preferSingleEndpoint: boolean = false,
): Promise<string> {
  if (preferSingleEndpoint && itemIds.length === 1) {
    const res = await formatCitationItem(spaceId, itemIds[0], style);
    return res.inText || '';
  }
  const chunks = chunkUniqueIds(itemIds, 100);
  if (chunks.length === 0) return '';
  const parts: string[] = [];
  for (const chunk of chunks) {
    const res = await batchFormatCitations(spaceId, chunk, style);
    const text =
      res.combinedInText ||
      res.citations
        .map((c) => c.citation?.inText)
        .filter(Boolean)
        .join('; ');
    if (text) parts.push(text);
  }
  return parts.join('; ');
}

async function exportChunkedLibraryBibliography(
  spaceId: string,
  params: {
    format: ExportFormatType;
    itemIds?: string[];
    collectionId?: string;
  },
): Promise<{ content: string; filename?: string } | null> {
  if (!Array.isArray(params.itemIds) || params.itemIds.length <= 500) {
    return exportLibraryBibliography(spaceId, params);
  }
  const chunks = chunkUniqueIds(params.itemIds, 500);
  const contents: string[] = [];
  let resolvedFilename: string | undefined;
  for (const chunk of chunks) {
    const res = await exportLibraryBibliography(spaceId, {
      ...params,
      itemIds: chunk,
    });
    if (res?.filename && !resolvedFilename) {
      resolvedFilename = res.filename;
    }
    if (res?.content) {
      contents.push(res.content);
    }
  }
  if (contents.length === 0) return null;
  const separator = params.format === 'bibtex' ? '\n\n' : '\n';
  return {
    content: contents.join(separator),
    filename: resolvedFilename,
  };
}

async function exportLibraryToFile(
  spaceId: string,
  params: {
    format: ExportFormatType;
    itemIds?: string[];
    collectionId?: string;
  },
  options: {
    fallbackFilename: string;
    successMessage?: string;
    errorMessage: string;
    logLabel: string;
  },
): Promise<void> {
  try {
    const res = await exportChunkedLibraryBibliography(spaceId, params);
    if (res?.content) {
      const downloadFilename = res.filename || options.fallbackFilename;
      triggerBrowserTextDownload(res.content, downloadFilename, 'text/plain;charset=utf-8');
      if (options.successMessage) {
        toast.success(options.successMessage);
      }
      return;
    }
  } catch (err) {
    logger.warn(options.logLabel, { error: err });
  }

  toast.error(options.errorMessage, { id: 'library-clipboard' });
}

export function warnIfRetractedHelper(
  retractedCount: number,
  totalSelectedCount: number,
  actionLabel: string,
): void {
  if (retractedCount > 0) {
    toast.warning(
      `Retraction Alert: ${retractedCount} of ${totalSelectedCount} selected item(s) have been retracted!`,
      {
        id: 'retraction-alert',
        description: `Proceeding with ${actionLabel}. Please verify validity before citing in your research.`,
        duration: 6000,
      },
    );
  }
}

export async function executeCopyMultiCite(
  items: Item[],
  spaceId: string,
  style: CslStyle = 'apa',
  retractedCount: number = 0,
): Promise<void> {
  warnIfRetractedHelper(retractedCount, items.length, 'citation formatting');
  if (style === 'latex') {
    const keys = items
      .map((p) => (p.citationKey || p.id)?.trim())
      .filter(Boolean);
    const citeCmd = `\\cite{${keys.join(', ')}}`;
    await copyWithToastHelper(citeCmd, `Copied ${citeCmd} to clipboard`);
    return;
  }

  const itemIds = items.map((p) => p.id).filter(Boolean);
  if (itemIds.length > 0) {
    try {
      const text = await formatBibliographyForIds(spaceId, itemIds, style);
      if (text) {
        await copyWithToastHelper(
          text,
          `Copied ${itemIds.length} citations (${style.toUpperCase()}) to clipboard`,
        );
        return;
      }
    } catch {
      toast.error('Failed to format citation. Please try again.', { id: 'library-clipboard' });
      return;
    }
  }
  toast.error('No valid items found to format citation.', { id: 'library-clipboard' });
}

export async function executeCopyInTextCite(
  items: Item[],
  spaceId: string,
  style: CslStyle = 'apa',
  retractedCount: number = 0,
): Promise<void> {
  warnIfRetractedHelper(retractedCount, items.length, 'in-text citation');
  const itemIds = items.map((p) => p.id).filter(Boolean);
  if (itemIds.length > 0) {
    try {
      const text = await formatInTextForIds(spaceId, itemIds, style);
      if (text) {
        await copyWithToastHelper(text, `Copied in-text citation (${itemIds.length} items)`);
        return;
      }
    } catch {
      toast.error('Failed to format citation. Please try again.', { id: 'library-clipboard' });
      return;
    }
  }
  toast.error('No valid items found to format citation.', { id: 'library-clipboard' });
}

export async function executeExportAllBibtex(
  items: Item[],
  spaceId: string,
  selectedCount: number,
  retractedCount: number = 0,
): Promise<void> {
  warnIfRetractedHelper(retractedCount, items.length, 'BibTeX export');
  const itemIds = items.map((p) => p.id).filter(Boolean);
  if (itemIds.length === 0) return;

  try {
    const res = await exportChunkedLibraryBibliography(spaceId, {
      format: 'bibtex',
      itemIds,
    });
    if (res?.content) {
      await copyWithToastHelper(
        res.content,
        `Copied BibTeX for ${selectedCount} reference(s) to clipboard`,
      );
      return;
    }
  } catch (err) {
    logger.warn('Backend BibTeX export failed', { error: err });
  }

  toast.error('Unable to export BibTeX for selected items', { id: 'library-clipboard' });
}

export async function executeDownloadBibFile(
  items: Item[],
  spaceId: string,
  selectedCount: number,
  retractedCount: number = 0,
): Promise<void> {
  warnIfRetractedHelper(retractedCount, items.length, 'BibTeX download');
  const itemIds = items.map((p) => p.id).filter(Boolean);
  if (itemIds.length === 0) return;

  await exportLibraryToFile(
    spaceId,
    { format: 'bibtex', itemIds },
    {
      fallbackFilename: `references-selected-${selectedCount}.bib`,
      errorMessage: 'Unable to generate BibTeX file for download',
      logLabel: 'Backend BibTeX export failed',
    },
  );
}

export async function executeDownloadFormatFile(
  items: Item[],
  spaceId: string,
  format: ExportFormatType,
  retractedCount: number = 0,
): Promise<void> {
  warnIfRetractedHelper(retractedCount, items.length, `${format.toUpperCase()} export`);
  const itemIds = items.map((p) => p.id).filter(Boolean);
  if (itemIds.length === 0) return;

  const ext = EXPORT_FORMAT_EXTENSION_MAP[format];
  await exportLibraryToFile(
    spaceId,
    { format, itemIds },
    {
      fallbackFilename: `references-selected-${items.length}.${ext}`,
      successMessage: `Exported ${items.length} item(s) as .${ext}`,
      errorMessage: `Unable to export ${format.toUpperCase()} file`,
      logLabel: `Backend ${format} export failed`,
    },
  );
}

export async function executeExportCollectionFormat(
  collectionId: string,
  collectionName: string,
  spaceId: string,
  format: ExportFormatType,
): Promise<void> {
  const ext = EXPORT_FORMAT_EXTENSION_MAP[format];
  const safeSlug = collectionName.toLowerCase().replace(/[^a-z0-9-_]+/g, '-') || 'collection';

  await exportLibraryToFile(
    spaceId,
    { format, collectionId },
    {
      fallbackFilename: `${safeSlug}.${ext}`,
      successMessage: `Exported "${collectionName}" as .${ext}`,
      errorMessage: `Unable to export collection as ${format.toUpperCase()}`,
      logLabel: `Collection ${format} export failed`,
    },
  );
}

export async function executeExportScopeFormat(
  spaceId: string,
  format: ExportFormatType,
  collectionId?: string,
): Promise<void> {
  const ext = EXPORT_FORMAT_EXTENSION_MAP[format];
  const dateSuffix = new Date().toISOString().slice(0, 10);

  await exportLibraryToFile(
    spaceId,
    { format, ...(collectionId ? { collectionId } : {}) },
    {
      fallbackFilename: `${collectionId ? 'collection-export' : 'library-export'}-${dateSuffix}.${ext}`,
      successMessage: `Exported library as .${ext}`,
      errorMessage: `Unable to export library as ${format.toUpperCase()}`,
      logLabel: `Library ${format} export failed`,
    },
  );
}

interface UseQuickCopyOptions {
  spaceId?: string;
  items?: Item[];
  selectedIds?: Set<string>;
  activeItemId?: string | null;
  defaultStyle?: CslStyle;
  enableKeydownListener?: boolean;
}

/**
 * Native Academic Quick Copy Coordinator:
 * - Ctrl+Shift+C (Cmd+Shift+C on macOS): Copy Selected References as Bibliography
 * - Ctrl+Shift+A (Cmd+Shift+A on macOS): Copy Selected References as In-text Citation
 */
export function useQuickCopyCoordinator({
  spaceId,
  items,
  selectedIds: propSelectedIds,
  activeItemId: propActiveItemId,
  defaultStyle,
  enableKeydownListener = true,
}: UseQuickCopyOptions = {}) {
  const { onboarding } = useOnboardingPreferences();
  const effectiveDefaultStyle: CslStyle = defaultStyle
    ? normalizeCitationStyleId(defaultStyle)
    : onboarding?.citationStyle
      ? normalizeCitationStyleId(onboarding.citationStyle)
      : 'apa-7th';
  const getTargetItemIds = useCallback((): string[] => {
    if (propSelectedIds && propSelectedIds.size > 0) {
      return Array.from(propSelectedIds);
    }
    const currentSelectedIds = useLibraryUIStore.getState().selectedIds;
    if (currentSelectedIds && currentSelectedIds.size > 0) {
      return Array.from(currentSelectedIds);
    }
    const currentActiveItemId =
      propActiveItemId !== undefined
        ? propActiveItemId
        : useLibraryUIStore.getState().activeItemId;
    if (currentActiveItemId) {
      return [currentActiveItemId];
    }
    return [];
  }, [propSelectedIds, propActiveItemId]);

  const warnRetractedIfNeeded = useCallback(
    (itemIds: string[], actionLabel: string) => {
      if (!items || items.length === 0 || itemIds.length === 0) return;
      const targetIdSet = new Set(itemIds);
      const retractedCount = items.filter(
        (catalogItem) => targetIdSet.has(catalogItem.id) && isItemRetracted(catalogItem),
      ).length;
      warnIfRetractedHelper(retractedCount, itemIds.length, actionLabel);
    },
    [items],
  );

  const copyBibliography = useCallback(
    async (style: CslStyle = effectiveDefaultStyle) => {
      const itemIds = getTargetItemIds();
      if (itemIds.length === 0) {
        toast.info('Select references first to copy citation', { id: 'quick-copy' });
        return;
      }

      warnRetractedIfNeeded(itemIds, 'citation formatting');

      const toastId = String(
        toast.loading(`Formatting bibliography (${style.toUpperCase()})...`, {
          id: 'quick-copy',
        }),
      );

      try {
        const text = await formatBibliographyForIds(spaceId, itemIds, style, true);

        if (!text.trim()) {
          toast.error('Unable to generate bibliography for selected items', { id: toastId });
          return;
        }

        await copyWithToastHelper(
          text,
          `Copied ${itemIds.length} reference${itemIds.length > 1 ? 's' : ''} (${style.toUpperCase()}) to clipboard`,
          toastId,
        );
      } catch (err: unknown) {
        toast.error('Citation copy failed', {
          description:
            err instanceof Error
              ? err.message
              : 'Could not contact citation formatting engine',
          id: toastId,
        });
      }
    },
    [getTargetItemIds, warnRetractedIfNeeded, spaceId, effectiveDefaultStyle],
  );

  const copyInTextCitation = useCallback(
    async (style: CslStyle = effectiveDefaultStyle) => {
      const itemIds = getTargetItemIds();
      if (itemIds.length === 0) {
        toast.info('Select references first to copy citation', { id: 'quick-copy' });
        return;
      }

      warnRetractedIfNeeded(itemIds, 'in-text citation');

      const toastId = String(
        toast.loading('Formatting in-text citation...', { id: 'quick-copy' }),
      );

      try {
        const text = await formatInTextForIds(spaceId, itemIds, style, true);

        if (!text.trim()) {
          toast.error('Unable to generate in-text citation', { id: toastId });
          return;
        }

        await copyWithToastHelper(
          text,
          `Copied in-text citation for ${itemIds.length} reference${itemIds.length > 1 ? 's' : ''} to clipboard`,
          toastId,
        );
      } catch (err: unknown) {
        toast.error('In-text citation copy failed', {
          description:
            err instanceof Error
              ? err.message
              : 'Could not contact citation formatting engine',
          id: toastId,
        });
      }
    },
    [getTargetItemIds, warnRetractedIfNeeded, spaceId, effectiveDefaultStyle],
  );

  // Global Keyboard Listener
  useEffect(() => {
    if (!enableKeydownListener) return undefined;
    const uaData = typeof navigator !== 'undefined' ? getRecordField(navigator, 'userAgentData') : undefined;
    const uaPlatform = getStringField(uaData, 'platform') ?? '';
    const isMac =
      typeof navigator !== 'undefined'
        ? /mac/i.test(navigator.userAgent) || /mac/i.test(uaPlatform)
        : false;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isInputOrModalFocused(e.target)) return;

      const modifier = isMac ? e.metaKey : e.ctrlKey;
      if (!modifier || !e.shiftKey) return;

      const key = e.key.toLowerCase();
      if (key === 'c') {
        e.preventDefault();
        e.stopPropagation();
        void copyBibliography();
      } else if (key === 'a') {
        e.preventDefault();
        e.stopPropagation();
        void copyInTextCitation();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [enableKeydownListener, copyBibliography, copyInTextCitation]);

  return useMemo(
    () => ({
      copyBibliography,
      copyInTextCitation,
    }),
    [copyBibliography, copyInTextCitation],
  );
}
