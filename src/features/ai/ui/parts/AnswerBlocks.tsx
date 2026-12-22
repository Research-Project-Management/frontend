'use client';

import { renderMarkdown } from '@/shared/components/markdown/render-markdown';
import { cn } from '@/shared/lib/utils';
import type { AnswerBlock } from '../../types/message';

interface TableContent {
  headers?: unknown[];
  rows?: unknown[][];
}

function asText(value: unknown): string {
  return typeof value === 'string' ? value : String(value ?? '');
}

function asItems(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(asText).filter(Boolean);
  if (value && typeof value === 'object' && 'items' in value) {
    const items = (value as { items?: unknown }).items;
    return Array.isArray(items) ? items.map(asText).filter(Boolean) : [];
  }
  return asText(value)
    .split('\n')
    .map((item) => item.replace(/^[-*•]\s*/, '').trim())
    .filter(Boolean);
}

function renderText(value: unknown) {
  return renderMarkdown(asText(value));
}

function renderTable(value: unknown) {
  if (!value || typeof value !== 'object') return renderText(value);
  const table = value as TableContent;
  const headers = Array.isArray(table.headers) ? table.headers.map(asText) : [];
  const rows = Array.isArray(table.rows)
    ? table.rows.filter(Array.isArray).map((row) => row.map(asText))
    : [];
  if (headers.length === 0 && rows.length === 0) return null;
  return (
    <div className="overflow-x-auto rounded-md border border-border">
      <table className="w-full border-collapse text-13">
        {headers.length > 0 && (
          <thead className="bg-muted/40">
            <tr>
              {headers.map((header, index) => (
                <th key={`header-${index}`} className="border-b border-border px-3 py-2 text-left font-medium">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={`row-${rowIndex}`} className="border-b border-border last:border-0">
              {row.map((cell, cellIndex) => (
                <td key={`cell-${rowIndex}-${cellIndex}`} className="px-3 py-2 align-top">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function renderBlock(block: AnswerBlock) {
  switch (block.type) {
    case 'bullets':
      return <ul className="list-disc space-y-1 pl-5">{asItems(block.content).map((item) => <li key={item}>{renderText(item)}</li>)}</ul>;
    case 'steps':
      return <ol className="list-decimal space-y-1 pl-5">{asItems(block.content).map((item) => <li key={item}>{renderText(item)}</li>)}</ol>;
    case 'table':
      return renderTable(block.content);
    case 'code':
      return <pre className="overflow-x-auto rounded-md border border-border bg-muted/30 p-3 font-mono text-12"><code>{asText(block.content)}</code></pre>;
    case 'quote':
      return <blockquote className="border-l border-border pl-3 text-muted-foreground">{renderText(block.content)}</blockquote>;
    case 'callout':
      return <div className="rounded-md border border-warning/40 bg-warning/5 px-3 py-2 text-13">{renderText(block.content)}</div>;
    case 'question':
      return <div className="rounded-md border border-border bg-muted/30 px-3 py-2 text-13">{renderText(block.content)}</div>;
    case 'paragraph':
    default:
      return renderText(block.content);
  }
}

export function AnswerBlocks({ blocks, className }: { blocks: AnswerBlock[]; className?: string }) {
  return (
    <div className={cn('space-y-2.5', className)} data-answer-blocks="">
      {blocks.map((block) => <div key={block.id} data-answer-block={block.type}>{renderBlock(block)}</div>)}
    </div>
  );
}
