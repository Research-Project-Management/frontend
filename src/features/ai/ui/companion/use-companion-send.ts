'use client';

import { useCallback, useEffect } from 'react';
import { readActiveExperimentsTurnContext } from '../../context/experiments';
import { readActiveBusinessModule } from '../../context/business';
import { buildActiveReaderTurnContext } from '../../context/reader-context';
import type { SourceEntry, SourceType } from '../../context/source.port';
import { buildTurnPayload } from '../../context/turn-payload';
import type { PendingPromptData, QuotedPassageData } from '../../engine/shell';
import type { TurnContext } from '../../types/context';
import type { SpaceType } from '@/shared/types/space.types';
import { MAX_READER_SCOPE_DOCS } from '../composer/ReaderScopePopover';

export interface CompanionSendOverrides {
  spaceId?: string | null;
  spaceType?: SpaceType;
  webSearchSites?: string[] | null;
  documentIds?: string[] | null;
  attachedFiles?: Array<{
    id: string;
    name: string;
    size?: number;
    type?: string;
    sourceType?: SourceType;
    hasPdf?: boolean;
    itemId?: string;
    fileId?: string;
  }>;
}

export interface UseCompanionSendParams {
  pathname?: string | null;
  isStreaming: boolean;
  send: (text: string, context?: TurnContext) => Promise<void>;
  activeSpaceId: string | null;
  activeSpaceType: SpaceType;
  activeChatId: string | null;
  isPaperReader: boolean;
  readerPaper: { id: string; title: string } | null;
  openReaderPapers: ReadonlyArray<{ id: string; title: string }>;
  selectedReaderPaperIds: readonly string[];
  sources: readonly SourceEntry[];
  webSearchEnabled: boolean;
  webSearchSites: readonly string[];
  clearTurnSources: () => void;
  quotedPassage: QuotedPassageData | null;
  setQuotedPassage: (q: QuotedPassageData | null) => void;
  setPromptToFill: (v: string) => void;
  pendingPrompt: PendingPromptData | null;
  setPendingPrompt: (p: PendingPromptData | null) => void;
}

export function useCompanionSend(params: UseCompanionSendParams) {
  const {
    pathname,
    isStreaming,
    send,
    activeSpaceId,
    activeSpaceType,
    activeChatId,
    isPaperReader,
    readerPaper,
    openReaderPapers,
    selectedReaderPaperIds,
    sources,
    webSearchEnabled,
    webSearchSites,
    clearTurnSources,
    quotedPassage,
    setQuotedPassage,
    setPromptToFill,
    pendingPrompt,
    setPendingPrompt,
  } = params;

  const handleSend = useCallback(
    async (rawText: string, overrides?: CompanionSendOverrides) => {
      if (isStreaming) return;

      const effectiveSpaceId =
        overrides?.spaceId !== undefined ? overrides.spaceId : activeSpaceId;
      const effectiveSpaceType = overrides?.spaceType ?? activeSpaceType;

      const extraSources: SourceEntry[] = [];
      if (overrides?.attachedFiles?.length) {
        for (const f of overrides.attachedFiles) {
          extraSources.push({
            id: f.id,
            name: f.name,
            size: f.size,
            enabled: true,
            sourceType: f.sourceType || 'upload',
            ...(f.itemId ? { itemId: f.itemId } : {}),
            ...(f.fileId ? { fileId: f.fileId } : {}),
            ...(f.hasPdf !== undefined ? { hasPdf: f.hasPdf } : {}),
          });
        }
      } else {
        for (const s of sources) {
          if (s.enabled) extraSources.push(s);
        }
      }

      const explicitTurnSources = [...extraSources];

      if (isPaperReader) {
        const orderedTabs = selectedReaderPaperIds.map((id) => ({
          id,
          title:
            openReaderPapers.find((p) => p.id === id)?.title ||
            (readerPaper?.id === id ? readerPaper.title : undefined) ||
            'Paper',
        }));
        for (const tab of [...orderedTabs].reverse()) {
          if (!extraSources.some((f) => f.id === tab.id)) {
            extraSources.unshift({
              id: tab.id,
              name: tab.title,
              enabled: true,
              sourceType: 'paper',
            });
          }
        }
      } else if (
        quotedPassage?.paperId &&
        !extraSources.some((f) => f.id === quotedPassage.paperId)
      ) {
        extraSources.unshift({
          id: quotedPassage.paperId,
          name: quotedPassage.paperTitle || 'Quoted Paper',
          enabled: true,
          sourceType: 'paper',
        });
      }

      const cappedSources = isPaperReader
        ? extraSources.slice(0, MAX_READER_SCOPE_DOCS)
        : extraSources;

      let finalMessageText = rawText.trim();
      if (quotedPassage?.text && !overrides) {
        const pageBadge = quotedPassage.pageNumber
          ? ` (p. ${quotedPassage.pageNumber})`
          : '';
        const quoteBlock = `> "${quotedPassage.text.trim()}"${pageBadge}`;
        finalMessageText = finalMessageText
          ? `${quoteBlock}\n\n${finalMessageText}`
          : `${quoteBlock}\n\nExplain this passage, its methodology or context, and why it is important in the paper.`;
      }

      if (!finalMessageText && cappedSources.length === 0) return;

      const usePaperEndpoint =
        isPaperReader &&
        cappedSources.length === 1 &&
        cappedSources[0].id === readerPaper?.id;

      if (!overrides) {
        setQuotedPassage(null);
        setPromptToFill('');
      }

      const experimentsCtx = readActiveExperimentsTurnContext(pathname, effectiveSpaceId);
      const activeModule = readActiveBusinessModule(pathname);
      const readerContext = await buildActiveReaderTurnContext({
        spaceId: effectiveSpaceId,
        sources: cappedSources,
      });

      const sendOptions = buildTurnPayload({
        mode: usePaperEndpoint ? 'paper' : 'chat',
        spaceId: effectiveSpaceId,
        spaceType: effectiveSpaceType,
        chatId: activeChatId,
        sources: cappedSources,
        attachmentSources: explicitTurnSources,
        extraDocumentIds: overrides?.documentIds,
        webSearchEnabled,
        webSearchSites,
        webSearchSitesOverride: overrides?.webSearchSites,
        activeModule,
        experiments: experimentsCtx,
        readerContext,
        paper:
          usePaperEndpoint && readerPaper
            ? {
                paperId: readerPaper.id,
                paperTitle: readerPaper.title,
                quotedPassage: quotedPassage?.text,
                pageNumber: quotedPassage?.pageNumber,
              }
            : quotedPassage?.paperId
              ? {
                  paperId: quotedPassage.paperId,
                  paperTitle: quotedPassage.paperTitle,
                  quotedPassage: quotedPassage.text,
                  pageNumber: quotedPassage.pageNumber,
                }
              : undefined,
      });

      if (!overrides && !isPaperReader) {
        clearTurnSources();
      }
      await send(finalMessageText, sendOptions);
    },
    [
      pathname,
      isStreaming,
      send,
      activeSpaceId,
      activeSpaceType,
      activeChatId,
      isPaperReader,
      readerPaper,
      openReaderPapers,
      selectedReaderPaperIds,
      sources,
      webSearchEnabled,
      webSearchSites,
      clearTurnSources,
      quotedPassage,
      setQuotedPassage,
      setPromptToFill,
    ],
  );

  // Consume external handoff prompts (Home ChatAi, Library Reader Ask AI)
  useEffect(() => {
    if (pendingPrompt && pendingPrompt.text && !isStreaming) {
      const prompt = { ...pendingPrompt };
      setPendingPrompt(null);
      void handleSend(prompt.text, {
        spaceId: prompt.spaceId,
        spaceType: prompt.spaceType,
        documentIds: prompt.documentIds,
        attachedFiles: prompt.attachedFiles,
        webSearchSites:
          prompt.webSearchSites || (prompt.webSearch ? ['*'] : undefined),
      });
    }
  }, [pendingPrompt, isStreaming, setPendingPrompt, handleSend]);

  return handleSend;
}
