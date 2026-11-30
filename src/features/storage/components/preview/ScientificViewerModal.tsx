'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Download,
  Copy,
  Check,
  Search,
  FileCode,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Loader2,
  Terminal,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { renderMarkdown } from '@/shared/components/markdown/render-markdown';
import type { StorageItem } from '@/features/storage/types/storage.types';
import { isScientificTextFile } from '@/features/storage/utils/storage.util';
import {
  resolveFileUrl,
  downloadFileUrl,
  fetchAuthorized,
} from '@/shared/lib/file-client';
import { copyToClipboard } from '@/shared/lib/utils';
import { logger } from '@/shared/lib/logger';
import { toast } from 'sonner';

interface JupyterOutput {
  text?: string | string[];
  data?: {
    'image/png'?: string;
    'text/plain'?: string | string[];
    [key: string]: unknown;
  };
}

interface JupyterCell {
  cell_type: string;
  source: string | string[];
  execution_count?: number | null;
  outputs?: JupyterOutput[];
}

interface JupyterNotebook {
  cells?: JupyterCell[];
}

const PAGE_SIZE = 20;

interface ScientificViewerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  file: StorageItem | null;
}

export default function ScientificViewerModal({
  open,
  onOpenChange,
  file,
}: ScientificViewerModalProps) {
  const [content, setContent] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);

  const filename = file?.filename || '';
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const isSupportedScientific = isScientificTextFile(filename);

  const isCsv = ext === 'csv' || ext === 'tsv';
  const isNotebook = ext === 'ipynb';
  const isLatex = ext === 'tex';
  const isMarkdown = ext === 'md' || ext === 'markdown';

  // Fetch full text content when modal opens
  useEffect(() => {
    let isCancelled = false;
    const controller = new AbortController();

    if (open && file?.url && isSupportedScientific) {
      setLoading(true);
      const url = resolveFileUrl(file.url);
      if (!url) {
        setLoading(false);
        return;
      }

      fetchAuthorized(url, { signal: controller.signal })
        .then((res) => {
          if (!res.ok) {
            throw new Error(`Failed to fetch file content: ${res.statusText}`);
          }
          return res.text();
        })
        .then((text) => {
          if (isCancelled) return;
          setContent(text);
          setLoading(false);
          setCurrentPage(1);
          setSearchQuery('');
        })
        .catch((err) => {
          if (isCancelled || err?.name === 'AbortError') return;
          logger.error('Failed to load scientific file content', err);
          setContent('// Unable to load file content: ' + (err instanceof Error ? err.message : 'Unknown error'));
          setLoading(false);
        });
    }

    return () => {
      isCancelled = true;
      controller.abort();
    };
  }, [open, file?.id, file?.url, isSupportedScientific]);

  // Copy handler
  const handleCopy = async () => {
    if (!content) return;
    await copyToClipboard(content);
    setCopied(true);
    toast.success('File content copied');
    setTimeout(() => setCopied(false), 2000);
  };

  // Download handler
  const handleDownload = () => {
    if (!file?.url) return;
    const url = resolveFileUrl(file.url);
    if (url) {
      downloadFileUrl(url, file.filename);
    }
  };

  // ── CSV Parser ────────────────────────────────────────────────────────
  const parsedCsv = useMemo(() => {
    if (!isCsv || !content) return null;
    const delimiter = ext === 'tsv' ? '\t' : ',';
    const lines = content.split(/\r?\n/).filter((line) => line.trim().length > 0);
    if (lines.length === 0) return null;

    const parseLine = (line: string): string[] => {
      const result: string[] = [];
      let current = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
          inQuotes = !inQuotes;
        } else if (char === delimiter && !inQuotes) {
          result.push(current.trim());
          current = '';
        } else {
          current += char;
        }
      }
      result.push(current.trim());
      return result;
    };

    const headers = parseLine(lines[0]);
    const rows = lines.slice(1).map((line) => parseLine(line));

    return { headers, rows };
  }, [isCsv, content, ext]);

  // Filtered CSV rows
  const filteredRows = useMemo(() => {
    if (!parsedCsv) return [];
    if (!searchQuery.trim()) return parsedCsv.rows;
    const q = searchQuery.toLowerCase();
    return parsedCsv.rows.filter((row) =>
      row.some((cell) => cell.toLowerCase().includes(q)),
    );
  }, [parsedCsv, searchQuery]);

  // Paged CSV rows
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [filteredRows, currentPage]);

  const totalPages = Math.ceil(filteredRows.length / PAGE_SIZE) || 1;

  // ── Jupyter Notebook Parser ──────────────────────────────────────────
  const parsedNotebook = useMemo(() => {
    if (!isNotebook || !content) return null;
    try {
      const nb = JSON.parse(content) as JupyterNotebook;
      const cells = nb && Array.isArray(nb.cells) ? nb.cells : [];
      return cells.map((cell, idx) => ({
        id: `cell-${idx}`,
        type: cell.cell_type, // 'markdown' or 'code'
        source: Array.isArray(cell.source) ? cell.source.join('') : cell.source || '',
        executionCount: cell.execution_count,
        outputs: (cell.outputs || []).map((out): { type: 'text'; text: string } | { type: 'image'; src: string } | null => {
          if (out.text) {
            return {
              type: 'text',
              text: Array.isArray(out.text) ? out.text.join('') : out.text,
            };
          }
          if (out.data?.['image/png']) {
            return {
              type: 'image',
              src: `data:image/png;base64,${out.data['image/png']}`,
            };
          }
          if (out.data?.['text/plain']) {
            return {
              type: 'text',
              text: Array.isArray(out.data['text/plain'])
                ? out.data['text/plain'].join('')
                : out.data['text/plain'],
            };
          }
          return null;
        }).filter((o): o is { type: 'text'; text: string } | { type: 'image'; src: string } => o !== null),
      }));
    } catch {
      return null;
    }
  }, [isNotebook, content]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[1000px] w-[95vw] h-[90dvh] p-0 flex flex-col overflow-hidden border border-border rounded-md shadow-raised-200">
        {/* Header */}
        <DialogHeader className="px-4 sm:px-5 py-3.5 border-b border-border bg-card/60 shrink-0">
          <div className="flex items-center justify-between gap-3 pr-6">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="size-8 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20">
                {isCsv ? (
                  <FileSpreadsheet className="size-4" />
                ) : isNotebook ? (
                  <Terminal className="size-4" />
                ) : (
                  <FileCode className="size-4" />
                )}
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-sm font-semibold text-foreground truncate leading-tight">
                  {filename}
                </DialogTitle>
                <DialogDescription className="sr-only">
                  Scientific file viewer for {filename}
                </DialogDescription>
                <div className="flex items-center gap-2 mt-0.5 text-xs text-muted-foreground">
                  <span className="font-mono uppercase text-10 px-1.5 py-0.2 rounded bg-muted text-muted-foreground border border-border">
                    {ext || 'file'}
                  </span>
                  {parsedCsv && (
                    <span>
                      {parsedCsv.rows.length} rows • {parsedCsv.headers.length} columns
                    </span>
                  )}
                  {parsedNotebook && (
                    <span>{parsedNotebook.length} cells</span>
                  )}
                </div>
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                aria-label="Copy content"
                onClick={handleCopy}
                disabled={loading}
                title="Copy content"
                className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {copied ? <Check className="size-4 text-success" /> : <Copy className="size-4" />}
              </button>
              <button
                type="button"
                aria-label="Download file"
                onClick={handleDownload}
                title="Download file"
                className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <Download className="size-4" />
              </button>
            </div>
          </div>
        </DialogHeader>

        {/* Body View */}
        <div className="flex-1 min-h-0 overflow-hidden flex flex-col bg-background">
          {loading ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 text-muted-foreground">
              <Loader2 className="size-6 animate-spin text-primary" />
              <span className="text-xs">Loading and parsing data structure…</span>
            </div>
          ) : isCsv && parsedCsv ? (
            /* ── CSV Interactive Table View ── */
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {/* Table search & pagination bar */}
              <div className="px-4 py-2.5 border-b border-border bg-card/40 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                  <input
                    type="text"
                    aria-label="Filter table data"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Filter table data…"
                    className="w-full pl-8 pr-3 py-1 text-xs rounded-md border border-border bg-background placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
                  />
                </div>

                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span>
                    Showing {paginatedRows.length} of {filteredRows.length} rows
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Previous page"
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={currentPage <= 1}
                      className="p-1 rounded-sm hover:bg-muted disabled:opacity-30 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      <ChevronLeft className="size-3.5" />
                    </button>
                    <span className="font-mono font-medium text-foreground px-1">
                      {currentPage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      aria-label="Next page"
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      disabled={currentPage >= totalPages}
                      className="p-1 rounded-sm hover:bg-muted disabled:opacity-30 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      <ChevronRight className="size-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Table scroll area */}
              <div className="flex-1 overflow-auto">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-muted/50 sticky top-0 border-b border-border z-10">
                    <tr>
                      <th className="px-3 py-2 text-left font-mono text-11 text-muted-foreground/60 border-r border-border/60 w-12 bg-muted/50">
                        #
                      </th>
                      {parsedCsv.headers.map((h, i) => (
                        <th
                          key={i}
                          className="px-3 py-2 text-left font-semibold text-foreground border-r border-border/60 whitespace-nowrap bg-muted/50"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40 font-mono">
                    {paginatedRows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-muted/30 transition-colors">
                        <td className="px-3 py-1.5 text-muted-foreground/50 border-r border-border/40 text-11">
                          {(currentPage - 1) * PAGE_SIZE + rIdx + 1}
                        </td>
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className="px-3 py-1.5 border-r border-border/40 whitespace-nowrap max-w-xs truncate text-foreground/90"
                            title={cell}
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : isNotebook && parsedNotebook ? (
            /* ── Jupyter Notebook View ── */
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              {parsedNotebook.map((cell, idx: number) => (
                <div
                  key={cell.id}
                  className="rounded-md border border-border/80 bg-card overflow-hidden text-xs"
                >
                  <div className="px-3 py-1.5 bg-muted/30 border-b border-border/60 flex items-center justify-between text-11 text-muted-foreground font-mono">
                    <span>
                      {cell.type === 'code'
                        ? `In [${cell.executionCount ?? ' '}]`
                        : `Markdown Cell #${idx + 1}`}
                    </span>
                    <span className="uppercase text-10">{cell.type}</span>
                  </div>

                  <div className="p-3">
                    {cell.type === 'markdown' ? (
                      <div className="prose prose-xs dark:prose-invert max-w-none">
                        {renderMarkdown(cell.source)}
                      </div>
                    ) : (
                      <pre className="font-mono text-xs overflow-x-auto text-foreground/90 leading-relaxed">
                        <code>{cell.source}</code>
                      </pre>
                    )}
                  </div>

                  {cell.outputs && cell.outputs.length > 0 && (
                    <div className="border-t border-border/60 bg-muted/10 p-3 space-y-2">
                      <span className="text-10 font-mono text-muted-foreground/70 uppercase">
                        Output:
                      </span>
                      {cell.outputs.map((out, oIdx: number) => (
                        <div key={oIdx}>
                          {out.type === 'image' ? (
                            <img
                              src={out.src}
                              alt="Notebook output plot"
                              className="max-w-full rounded border border-border"
                            />
                          ) : (
                            <pre className="font-mono text-11 text-muted-foreground bg-muted/30 p-2 rounded overflow-x-auto">
                              {out.text}
                            </pre>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            /* ── Preformatted Code / LaTeX / Text View ── */
            <div className="flex-1 overflow-auto p-4">
              {isLatex || isMarkdown ? (
                <div className="max-w-3xl mx-auto space-y-4">
                  <div className="p-4 rounded-lg border border-border bg-card/60">
                    <p className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1.5">
                      <BookOpen className="size-3.5 text-primary" />
                      Content Preview:
                    </p>
                    <div className="prose prose-sm dark:prose-invert max-w-none text-sm">
                      {renderMarkdown(content)}
                    </div>
                  </div>

                  <div className="p-4 rounded-lg border border-border bg-card/40">
                    <p className="text-xs font-semibold text-muted-foreground mb-2">
                      Raw Source ({ext}):
                    </p>
                    <pre className="font-mono text-xs overflow-x-auto text-muted-foreground whitespace-pre-wrap">
                      <code>{content}</code>
                    </pre>
                  </div>
                </div>
              ) : (
                <pre className="font-mono text-xs text-foreground/90 whitespace-pre-wrap leading-relaxed">
                  <code>{content}</code>
                </pre>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
