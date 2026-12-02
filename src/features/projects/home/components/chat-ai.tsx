'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Composer,
  ContextPicker,
  useActiveAiSpace,
  useAiCompanionStore,
  useTurnContext,
  type ContextTab,
} from '@/features/ai';

interface ChatAiProps {
  onSend?: (
    text: string,
    projectId?: string,
    webSearchSites?: string[],
  ) => void;
}

export default function ChatAi({ onSend }: ChatAiProps) {
  const router = useRouter();
  const setPendingWorkspacePrompt = useAiCompanionStore(
    (s) => s.setPendingWorkspacePrompt,
  );

  const { spaceId: defaultSpaceId } = useActiveAiSpace();
  const [pickerTab, setPickerTab] = useState<ContextTab | null>(null);
  const turnCtx = useTurnContext({ spaceId: defaultSpaceId });

  const selectedIdSet = useMemo(
    () => new Set(turnCtx.sources.map((s) => s.id)),
    [turnCtx.sources],
  );

  const handleSend = (text: string) => {
    const webSites = turnCtx.webSearchEnabled
      ? turnCtx.webSearchSites.length > 0
        ? turnCtx.webSearchSites
        : ['*']
      : undefined;

    setPendingWorkspacePrompt({
      text,
      spaceId: defaultSpaceId,
      projectId: defaultSpaceId,
      documentIds:
        turnCtx.enabledDocumentIds.length > 0
          ? turnCtx.enabledDocumentIds
          : undefined,
      attachedFiles:
        turnCtx.attachments.length > 0
          ? turnCtx.attachments.map((a) => ({
              id: a.id,
              name: a.name,
              size: a.size,
              type: a.type,
              sourceType: a.sourceType,
              hasPdf: a.hasPdf,
              itemId: a.itemId,
              fileId: a.fileId,
            }))
          : undefined,
      webSearch: turnCtx.webSearchEnabled,
      webSearchSites: webSites,
    });

    onSend?.(text, defaultSpaceId || undefined, webSites);
    turnCtx.clearSources();
    router.push(
      defaultSpaceId
        ? `/ai?project=${encodeURIComponent(defaultSpaceId)}`
        : '/ai',
    );
  };

  return (
    <div className="w-full">
      <Composer
        variant="inline"
        placeholder="Ask about your project, library papers, or drafts…"
        className="p-0 bg-transparent"
        showDisclaimer={false}
        sources={turnCtx.sources}
        uploadingFiles={turnCtx.uploadingFiles}
        isUploading={turnCtx.isUploading}
        onUploadFiles={turnCtx.uploadFiles}
        onRemoveSource={turnCtx.removeSource}
        onToggleSource={turnCtx.toggleSource}
        onOpenPicker={setPickerTab}
        webSearchEnabled={turnCtx.webSearchEnabled}
        webSearchSites={turnCtx.webSearchSites}
        onWebSearchChange={turnCtx.setWebSearchEnabled}
        onWebSearchSitesChange={turnCtx.setWebSearchSites}
        onSend={handleSend}
      />

      <ContextPicker
        open={Boolean(pickerTab)}
        onOpenChange={(open) => !open && setPickerTab(null)}
        initialTab={pickerTab ?? 'library'}
        spaceId={defaultSpaceId}
        selectedIds={selectedIdSet}
        onSelect={(entries) => turnCtx.addSources(entries)}
      />
    </div>
  );
}
