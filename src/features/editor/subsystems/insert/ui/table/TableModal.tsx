'use client';

/**
 * TableModal.tsx
 *
 * Academic Table Insertion & Customization Modal:
 * - Table tab: interactive grid, column alignments, horizontal merge/unmerge,
 *   border toggles (Booktabs / Outer / Horizontal / Vertical), Caption and Label
 * - Import tab: paste Excel/TSV, CSV, or LaTeX tabular snippet
 * - Create with AI tab: natural language prompt and image upload / drag-and-drop
 */

import React, { useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ListFilter,
  Plus,
  Trash2,
  Merge,
  Split,
} from 'lucide-react';
import { useSettingsStore } from '@/features/editor/core/store/settings.store';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/shared/components/ui/dialog';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/components/ui/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Tabs, TabsList, TabsTrigger } from '@/shared/components/ui/tabs';
import { cn } from '@/shared/lib/utils';
import { useTableEditor, type TableTab } from '../../hooks/useTableEditor';
import type { TableCellMerge } from '@/features/editor/domain/latex/table-matrix';
import { TableImportTab } from './TableImportTab';
import { TableExperimentsTab } from './TableExperimentsTab';
import { TableAiTab } from './TableAiTab';

export interface TableModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInsert: (latexCode: string) => void;
  initialTab?: TableTab | 'matrix';
  initialLatex?: string;
  pageId?: string | null;
  spaceId?: string | null;
}

interface CellSelection {
  row: number;
  anchorCol: number;
  focusCol: number;
}

function getMergeAt(
  merges: TableCellMerge[],
  row: number,
  col: number,
): TableCellMerge | undefined {
  return merges.find(
    (m) => m.row === row && col >= m.col && col < m.col + m.colSpan,
  );
}

export function TableModal({
  open,
  onOpenChange,
  onInsert,
  initialTab = 'table',
  initialLatex = '',
  pageId,
  spaceId,
}: TableModalProps) {
  const isEditMode = Boolean(initialLatex?.trim());
  const {
    tab,
    setTab,
    rows,
    cols,
    headers,
    cells,
    alignments,
    style,
    merges,
    borders,
    caption,
    setCaption,
    label,
    setLabel,
    centering,
    setCentering,
    hasHeader,
    setHasHeader,
    importText,
    setImportText,
    updateCell,
    updateHeader,
    cycleAlignment,
    addRow,
    removeRow,
    addColumn,
    removeColumn,
    mergeCells,
    unmergeCell,
    toggleBorder,
    applyBooktabs,
    importFromText,
    insertTable,
  } = useTableEditor({
    onInsert,
    onClose: () => onOpenChange(false),
    initialTab,
    initialLatex,
  });

  const aiEnabled = useSettingsStore((s) => s.aiAssistEnabled);
  const activeTab: TableTab = !aiEnabled && tab === 'ai' ? 'table' : tab;

  const [selection, setSelection] = useState<CellSelection | null>(null);

  const handleCellPointerDown = (
    e: React.MouseEvent<HTMLInputElement>,
    row: number,
    col: number,
  ) => {
    const existingMerge = getMergeAt(merges, row, col);
    if (e.shiftKey && selection && selection.row === row) {
      if (selection.anchorCol !== col) {
        e.preventDefault();
      }
      const targetCol = existingMerge
        ? existingMerge.col + existingMerge.colSpan - 1
        : col;
      setSelection({ ...selection, focusCol: targetCol });
      return;
    }

    if (existingMerge) {
      setSelection({
        row,
        anchorCol: existingMerge.col,
        focusCol: existingMerge.col + existingMerge.colSpan - 1,
      });
    } else {
      setSelection({ row, anchorCol: col, focusCol: col });
    }
  };

  const validSelection =
    selection && selection.row < rows && (selection.row !== -1 || hasHeader)
      ? selection
      : null;

  const selStartCol = validSelection
    ? Math.max(0, Math.min(validSelection.anchorCol, validSelection.focusCol))
    : -1;
  const selEndCol = validSelection
    ? Math.min(cols - 1, Math.max(validSelection.anchorCol, validSelection.focusCol))
    : -1;

  const activeMerge =
    validSelection && selStartCol >= 0
      ? getMergeAt(merges, validSelection.row, selStartCol)
      : undefined;

  const isSingleMerged = Boolean(
    activeMerge &&
      validSelection &&
      selStartCol >= activeMerge.col &&
      selEndCol < activeMerge.col + activeMerge.colSpan,
  );

  const canMerge = Boolean(
    validSelection && selEndCol > selStartCol && !isSingleMerged,
  );

  const isBooktabs =
    style === 'booktabs' &&
    !borders.outer &&
    !borders.innerHorizontal &&
    !borders.innerVertical;

  const mergeByCellKey = React.useMemo(() => {
    const map = new Map<string, (typeof merges)[number]>();
    for (const m of merges) {
      map.set(`${m.row}:${m.col}`, m);
    }
    return map;
  }, [merges]);

  const renderRowCells = (rowIdx: number, values: string[], isHeader: boolean) => {
    const out: React.ReactNode[] = [];
    let c = 0;

    while (c < cols) {
      const colIdx = c;
      const merge = mergeByCellKey.get(`${rowIdx}:${colIdx}`);
      const span = merge ? Math.max(1, Math.min(merge.colSpan, cols - colIdx)) : 1;
      const align = alignments[colIdx] || 'c';
      const isSelected = Boolean(
        validSelection &&
          validSelection.row === rowIdx &&
          !(colIdx + span - 1 < selStartCol || colIdx > selEndCol),
      );
      const alignClass =
        align === 'l' ? 'text-left' : align === 'r' ? 'text-right' : 'text-center';

      out.push(
        <td
          key={`${rowIdx}-${colIdx}`}
          colSpan={span}
          className="p-0 align-middle border-r border-border/60"
        >
          <Input
            value={values[colIdx] ?? ''}
            onMouseDown={(e) => handleCellPointerDown(e, rowIdx, colIdx)}
            onChange={(e) =>
              isHeader
                ? updateHeader(colIdx, e.target.value)
                : updateCell(rowIdx, colIdx, e.target.value)
            }
            aria-label={
              isHeader ? `Header ${colIdx + 1}` : `Row ${rowIdx + 1} Column ${colIdx + 1}`
            }
            className={cn(
              'h-9 text-12 border-0 rounded-none bg-transparent shadow-none px-2.5 focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary',
              isHeader && 'font-semibold',
              alignClass,
              span > 1 && 'bg-primary/5',
              isSelected && 'bg-primary/10 ring-1 ring-inset ring-primary',
            )}
          />
        </td>,
      );
      c += span;
    }

    return out;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1.5rem)] sm:max-w-2xl max-h-[85dvh] flex flex-col p-0 gap-0 overflow-hidden bg-background border border-border shadow-raised-200 rounded-md">
        <DialogHeader className="px-5 pt-4 pb-3 border-b border-border bg-background shrink-0 space-y-0">
          <div className="flex items-center justify-between gap-3 pr-6">
            <div>
              <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
                {isEditMode ? 'Edit table' : 'Insert table'}
              </DialogTitle>
              <DialogDescription className="sr-only">
                {isEditMode
                  ? 'Modify table cells, alignment, borders, and caption.'
                  : 'Build a table, import spreadsheet data, insert from experiments, or generate one with AI.'}
              </DialogDescription>
            </div>

            {!isEditMode && (
              <Tabs
                value={activeTab}
                onValueChange={(v) => {
                  if (v === 'table' || v === 'import' || v === 'experiments' || v === 'ai') setTab(v);
                }}
                className="shrink-0"
              >
                <TabsList aria-label="Insert table mode" className="h-7 p-0.5 rounded-md">
                  <TabsTrigger
                    value="table"
                    className="h-6 px-2.5 text-12 rounded-sm shadow-none cursor-pointer"
                  >
                    Table
                  </TabsTrigger>
                  <TabsTrigger
                    value="import"
                    className="h-6 px-2.5 text-12 rounded-sm shadow-none cursor-pointer"
                  >
                    Import
                  </TabsTrigger>
                  <TabsTrigger
                    value="experiments"
                    className="h-6 px-2.5 text-12 rounded-sm shadow-none cursor-pointer"
                  >
                    Experiments
                  </TabsTrigger>
                  {aiEnabled && (
                    <TabsTrigger
                      value="ai"
                      className="h-6 px-2.5 text-12 rounded-sm shadow-none cursor-pointer"
                    >
                      Create with AI
                    </TabsTrigger>
                  )}
                </TabsList>
              </Tabs>
            )}
          </div>
        </DialogHeader>

        {activeTab === 'table' && (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* 1. Clean Toolbar: all controls grouped together on the left */}
            <div className="px-5 pt-3 pb-2.5 flex items-center gap-1.5 shrink-0 bg-background">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => addRow()}
                className="h-7 px-2.5 text-12 gap-1 cursor-pointer shadow-none"
              >
                <Plus className="size-3.5" />
                <span>Row</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => addColumn()}
                className="h-7 px-2.5 text-12 gap-1 cursor-pointer shadow-none"
              >
                <Plus className="size-3.5" />
                <span>Column</span>
              </Button>

              {isSingleMerged && activeMerge && validSelection ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => unmergeCell(validSelection.row, activeMerge.col)}
                  className="h-7 px-2.5 text-12 gap-1 cursor-pointer shadow-none"
                  title="Split merged cell back into columns"
                >
                  <Split className="size-3.5" />
                  <span>Unmerge</span>
                </Button>
              ) : canMerge && validSelection ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    mergeCells(validSelection.row, selStartCol, selEndCol);
                    setSelection({
                      row: validSelection.row,
                      anchorCol: selStartCol,
                      focusCol: selEndCol,
                    });
                  }}
                  className="h-7 px-2.5 text-12 gap-1 cursor-pointer shadow-none"
                >
                  <Merge className="size-3.5" />
                  <span>Merge ({selEndCol - selStartCol + 1})</span>
                </Button>
              ) : null}

              <Popover>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label="Table options"
                        className="size-7 rounded-md cursor-pointer shadow-none text-muted-foreground hover:text-foreground"
                      >
                        <ListFilter className="size-3.5" />
                      </Button>
                    </PopoverTrigger>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" sideOffset={6} className="text-11">
                    Table options
                  </TooltipContent>
                </Tooltip>
                <PopoverContent align="start" sideOffset={6} className="w-52 p-3 space-y-3">
                  <div className="space-y-2">
                    <p className="text-11 font-medium text-muted-foreground">Borders</p>
                    <label className="flex items-center gap-2 text-12 text-foreground cursor-pointer">
                      <Checkbox
                        checked={isBooktabs}
                        onCheckedChange={(checked) => {
                          if (checked) applyBooktabs();
                        }}
                      />
                      <span>Booktabs</span>
                    </label>
                    <label className="flex items-center gap-2 text-12 text-foreground cursor-pointer">
                      <Checkbox
                        checked={borders.outer}
                        onCheckedChange={() => toggleBorder('outer')}
                      />
                      <span>Outer border</span>
                    </label>
                    <label className="flex items-center gap-2 text-12 text-foreground cursor-pointer">
                      <Checkbox
                        checked={borders.innerHorizontal}
                        onCheckedChange={() => toggleBorder('innerHorizontal')}
                      />
                      <span>Horizontal lines</span>
                    </label>
                    <label className="flex items-center gap-2 text-12 text-foreground cursor-pointer">
                      <Checkbox
                        checked={borders.innerVertical}
                        onCheckedChange={() => toggleBorder('innerVertical')}
                      />
                      <span>Vertical lines</span>
                    </label>
                  </div>

                  <div className="border-t border-border pt-2.5 space-y-2">
                    <p className="text-11 font-medium text-muted-foreground">Layout</p>
                    <label className="flex items-center gap-2 text-12 text-foreground cursor-pointer">
                      <Checkbox
                        checked={hasHeader}
                        onCheckedChange={(c) => setHasHeader(Boolean(c))}
                      />
                      <span>Header row</span>
                    </label>
                    <label className="flex items-center gap-2 text-12 text-foreground cursor-pointer">
                      <Checkbox
                        checked={centering}
                        onCheckedChange={(c) => setCentering(Boolean(c))}
                      />
                      <span>Center table</span>
                    </label>
                  </div>
                </PopoverContent>
              </Popover>
            </div>

            {/* 2. Seamless Spreadsheet-style Table Grid */}
            <div className="flex-1 min-h-0 overflow-auto px-5 py-1 bg-background">
              <div className="border border-border rounded-md overflow-hidden">
                <table className="w-full border-collapse text-12">
                  <thead>
                    <tr className="bg-muted/30 border-b border-border/70">
                      <th className="w-9 h-7 border-r border-border/60 text-center font-mono text-11 text-muted-foreground/70 select-none">
                        #
                      </th>
                      {Array.from({ length: cols }, (_, cIdx) => {
                        const align = alignments[cIdx] || 'c';
                        const AlignIcon =
                          align === 'l'
                            ? AlignLeft
                            : align === 'r'
                              ? AlignRight
                              : AlignCenter;
                        return (
                          <th
                            key={`col-ctrl-${cIdx}`}
                            className="group/col h-7 px-2 min-w-[100px] font-normal border-r border-border/60"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <Button variant="ghost"
                                type="button"
                                onClick={() => cycleAlignment(cIdx)}
                                className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal inline-flex items-center justify-center size-5 rounded text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer transition-colors"
                                title={`Column ${cIdx + 1} alignment (click to cycle)`}
                                aria-label={`Cycle alignment for column ${cIdx + 1}`}
                              >
                                <AlignIcon className="size-3.5" />
                              </Button>
                              {cols > 1 && (
                                <Button variant="ghost"
                                  type="button"
                                  onClick={() => removeColumn(cIdx)}
                                  className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit hover:bg-transparent whitespace-normal inline-flex items-center justify-center size-5 rounded text-muted-foreground hover:text-destructive opacity-0 group-hover/col:opacity-100 focus-visible:opacity-100 cursor-pointer transition-all"
                                  aria-label={`Remove Column ${cIdx + 1}`}
                                  title="Remove column"
                                >
                                  <Trash2 className="size-3" />
                                </Button>
                              )}
                            </div>
                          </th>
                        );
                      })}
                      <th className="w-8" />
                    </tr>

                    {hasHeader && (
                      <tr className="bg-muted/15 border-b border-border">
                        <td className="w-9 h-9 border-r border-border/60 text-center font-mono text-11 text-muted-foreground select-none">
                          H
                        </td>
                        {renderRowCells(-1, headers, true)}
                        <td className="w-8" />
                      </tr>
                    )}
                  </thead>

                  <tbody>
                    {Array.from({ length: rows }, (_, rIdx) => (
                      <tr
                        key={`row-${rIdx}`}
                        className={cn(
                          'group/row hover:bg-muted/15',
                          rIdx < rows - 1 && 'border-b border-border/60',
                        )}
                      >
                        <td className="w-9 h-9 border-r border-border/60 text-center font-mono text-11 text-muted-foreground/80 select-none">
                          {rIdx + 1}
                        </td>
                        {renderRowCells(rIdx, cells[rIdx] || [], false)}
                        <td className="w-8 text-center">
                          {rows > 1 && (
                            <Button variant="ghost"
                              type="button"
                              onClick={() => removeRow(rIdx)}
                              className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit hover:bg-transparent whitespace-normal inline-flex items-center justify-center size-6 rounded text-muted-foreground hover:text-destructive opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 cursor-pointer transition-all"
                              aria-label={`Delete Row ${rIdx + 1}`}
                              title="Delete row"
                            >
                              <Trash2 className="size-3" />
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 3. Clean Metadata Section: Caption + Label */}
            <div className="px-5 pt-4 pb-2 bg-background shrink-0 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_200px] gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="table-caption-input"
                    className="block text-12 font-medium text-foreground"
                  >
                    Caption
                  </label>
                  <Input
                    id="table-caption-input"
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="Optional table caption"
                    className="h-8 text-12 bg-background"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="table-label-input"
                    className="block text-12 font-medium text-foreground"
                  >
                    Label
                  </label>
                  <Input
                    id="table-label-input"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="tab:example"
                    className="h-8 text-12 font-mono bg-background"
                  />
                </div>
              </div>
              {Boolean(label.trim() && !caption.trim()) && (
                <p className="text-11 text-muted-foreground">
                  Caption is required for numbered <code className="font-mono">\ref</code>
                </p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'import' && (
          <TableImportTab
            importText={importText}
            onChangeText={setImportText}
            onCancel={() => onOpenChange(false)}
            onImport={() => {
              if (importFromText()) {
                setTab('table');
              }
            }}
          />
        )}

        {activeTab === 'experiments' && (
          <TableExperimentsTab
            pageId={pageId}
            spaceId={spaceId}
            onCancel={() => onOpenChange(false)}
            onApplyRaw={(output) => {
              const ok = importFromText(output);
              if (!ok) setImportText(output);
              return ok;
            }}
            onDirectInsert={(latexCode) => {
              onInsert(latexCode);
              onOpenChange(false);
            }}
            onSwitchToGrid={() => setTab('table')}
          />
        )}

        {activeTab === 'ai' && aiEnabled && (
          <TableAiTab
            pageId={pageId}
            spaceId={spaceId}
            onCancel={() => onOpenChange(false)}
            onApplyRaw={(output) => {
              const ok = importFromText(output);
              if (!ok) setImportText(output);
              return ok;
            }}
            onSuccess={() => setTab('table')}
          />
        )}

        {activeTab === 'table' && (
          <DialogFooter className="px-5 py-3 border-t border-border bg-background flex items-center justify-end gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-8 px-3 text-12 cursor-pointer shadow-none"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={insertTable}
              className="h-8 px-3 text-12 font-medium bg-primary text-primary-foreground hover:bg-primary-hover cursor-pointer shadow-none"
            >
              {isEditMode ? 'Update table' : 'Insert table'}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
