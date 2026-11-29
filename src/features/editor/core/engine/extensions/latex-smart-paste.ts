/**
 * latex-smart-paste.ts
 *
 * CodeMirror 6 Smart Paste Extension (Engines Layer).
 *
 * Implements Overleaf 1:1 Parity for:
 * 1. Image pasting: Automatically extracts pasted screenshots / image blobs,
 *    generates `\begin{figure} \includegraphics ... \end{figure}`, and initiates
 *    background asset upload to the project's filestore.
 * 2. Table pasting: Detects HTML <table> elements or TSV spreadsheets (Excel, Google Sheets)
 *    and converts them to formatted LaTeX `\begin{table} \begin{tabular} ... \end{tabular} \end{table}`.
 * 3. Rich text pasting: Converts headings, bold, italic, lists, and links from Word/Google Docs
 *    into corresponding semantic LaTeX syntax.
 */

import { EditorView } from '@codemirror/view';
import { logger } from '@/shared/lib/logger';
import {
  isTableData,
  parseTableToLatex,
  isImageData,
  extractImageFile,
  generateFigureLatex,
  isRichTextHtml,
  parseHtmlToLatex,
} from '@/features/editor/domain/latex/smart-paste';
import { editorCommandBus } from '@/features/editor/core/bus/command-bus';
import { usePageStore } from '@/features/editor/core/store/editor.store';
import { filestore } from '@/features/editor/sdk/pages.service';

export interface LatexSmartPasteOptions {
  spaceId?: string;
  projectId?: string;
  enableSmartPaste?: boolean;
  uploadFile?: (spaceOrProjectId: string, file: File, name: string) => Promise<unknown>;
  onFileTreeUpdated?: () => void;
}

function defaultUploadFile(projectId: string, file: File, name: string): Promise<unknown> {
  const pageState = typeof usePageStore?.getState === 'function' ? usePageStore.getState() : undefined;
  const resolvedSpaceId = pageState?.spaceId?.trim() || projectId;
  const resolvedPageId = pageState?.rootPageId || pageState?.parentPageId || undefined;
  return filestore.upload(resolvedSpaceId, file, name, resolvedPageId);
}

export function createLatexSmartPasteExtension(options: LatexSmartPasteOptions = {}) {
  const {
    spaceId,
    projectId,
    enableSmartPaste = true,
    uploadFile = defaultUploadFile,
    onFileTreeUpdated = () => editorCommandBus.dispatch({ type: 'filetree:updated' }),
  } = options;
  const targetSpaceId = spaceId || projectId;

  return EditorView.domEventHandlers({
    paste(event, view) {
      if (view.state.readOnly || !enableSmartPaste || !event.clipboardData) {
        return false;
      }

      const clipboard = event.clipboardData;

      // 1. Paste Image Data (Screenshots, copied image files)
      if (isImageData(clipboard)) {
        const file = extractImageFile(clipboard);
        if (file) {
          event.preventDefault();
          const figureSnippet = generateFigureLatex(file.name);
          const { from, to } = view.state.selection.main;
          view.dispatch({
            changes: { from, to, insert: figureSnippet },
            selection: { anchor: from + figureSnippet.length },
          });

          // Upload image in background if spaceId / projectId is provided
          if (targetSpaceId) {
            uploadFile(targetSpaceId, file, file.name)
              .then(() => {
                onFileTreeUpdated();
              })
              .catch((err) => {
                logger.error('[SmartPaste] Image upload failed', err);
              });
          }
          return true;
        }
      }

      // 2. Paste Tabular Data (Excel, Google Sheets, TSV, HTML table)
      if (isTableData(clipboard)) {
        const tableLatex = parseTableToLatex(clipboard);
        if (tableLatex) {
          event.preventDefault();
          const { from, to } = view.state.selection.main;
          view.dispatch({
            changes: { from, to, insert: tableLatex },
            selection: { anchor: from + tableLatex.length },
          });
          return true;
        }
      }

      // 3. Paste Formatted Rich Text (Word, Google Docs, Apple Pages, Web)
      if (isRichTextHtml(clipboard)) {
        const html = clipboard.getData('text/html');
        const richLatex = parseHtmlToLatex(html);
        if (richLatex && richLatex.trim().length > 0) {
          event.preventDefault();
          const { from, to } = view.state.selection.main;
          view.dispatch({
            changes: { from, to, insert: richLatex },
            selection: { anchor: from + richLatex.length },
          });
          return true;
        }
      }

      return false;
    },
  });
}
