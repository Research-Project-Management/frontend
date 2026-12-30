'use client';

import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { pagesService } from '@/features/editor/core/sdk';
import { invalidateFileTreeQueries } from '@/features/editor/core/queries/document.queries';
import {
  editorCommandBus,
  usePageStore,
  resolveEditorScopeFromState,
} from '@/features/editor/core';
import {
  FIELD_GROUP_CLASS,
  FIELD_INPUT_CLASS,
  FIELD_LABEL_CLASS,
  PANE_BODY_CLASS,
  PANE_CANCEL_BUTTON_CLASS,
  PANE_FOOTER_CLASS,
  PANE_SUBMIT_BUTTON_CLASS,
} from './add-files-pane.styles';

export interface UrlTabPaneProps {
  parentPageId: string | null;
  projectId?: string;
  onClose: () => void;
}

export function UrlTabPane({
  parentPageId,
  projectId,
  onClose,
}: UrlTabPaneProps) {
  const queryClient = useQueryClient();
  const resolvedSpaceId = usePageStore(
    (s) => resolveEditorScopeFromState(s, { pageId: parentPageId, spaceId: projectId }).effectiveScopeId,
  );
  const [url, setUrl] = useState('');
  const [filename, setFilename] = useState('');
  const [isImporting, setIsImporting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = url.trim();
    if (!trimmedUrl) return;

    const targetSpaceId = resolvedSpaceId || projectId || parentPageId || '';
    if (!targetSpaceId) {
      toast.error('Could not import file right now', { id: 'url-import' });
      return;
    }

    setIsImporting(true);
    const toastId = toast.loading('Fetching file from URL...');
    try {
      const res = await pagesService.export.importFromUrl(targetSpaceId, {
        url: trimmedUrl,
        filename: filename.trim() || undefined,
        pageId: parentPageId || undefined,
      });

      invalidateFileTreeQueries(queryClient, {
        parentPageId: parentPageId || undefined,
      });
      editorCommandBus.dispatch({ type: 'filetree:updated' });

      toast.success(`Imported ${res.filename}`, { id: toastId });
      setUrl('');
      setFilename('');
      onClose();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to import file from URL.',
        { id: toastId },
      );
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex-1 flex flex-col justify-between"
    >
      <div className={PANE_BODY_CLASS}>
        <div className={`${FIELD_GROUP_CLASS} pt-1`}>
          <label htmlFor="import-url-input" className={FIELD_LABEL_CLASS}>
            URL to fetch file from <span className="text-destructive">*</span>
          </label>
          <Input
            id="import-url-input"
            type="url"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.com/paper/references.bib"
            className={FIELD_INPUT_CLASS}
            autoFocus
          />
        </div>

        <div className={FIELD_GROUP_CLASS}>
          <label htmlFor="import-url-filename" className={FIELD_LABEL_CLASS}>
            File name
          </label>
          <Input
            id="import-url-filename"
            type="text"
            value={filename}
            onChange={(e) => setFilename(e.target.value)}
            placeholder="e.g. references.bib"
            className={FIELD_INPUT_CLASS}
          />
        </div>
      </div>

      <div className={PANE_FOOTER_CLASS}>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onClose}
          disabled={isImporting}
          className={PANE_CANCEL_BUTTON_CLASS}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          size="sm"
          disabled={isImporting || !url.trim()}
          className={PANE_SUBMIT_BUTTON_CLASS}
        >
          {isImporting && (
            <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" strokeWidth={1.5} />
          )}
          <span>Import file</span>
        </Button>
      </div>
    </form>
  );
}
