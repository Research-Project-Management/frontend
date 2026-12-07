'use client';

/**
 * useTableEditor.ts
 *
 * State and actions hook for TableModal:
 * - Blank 3x3 grid defaults
 * - Row/column edits, column alignments, horizontal cell merges, border toggles
 * - TSV/CSV/LaTeX import parser and LaTeX output generation
 */

import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import {
  type TableAlignment,
  type TableStyle,
  type TableCellMerge,
  type TableBorderConfig,
  generateLatexTable,
  parseLatexTabular,
  parseDelimitedTextToGrid,
} from '@/features/editor/domain/latex/table-matrix';

export type TableTab = 'table' | 'import' | 'experiments' | 'ai';

export interface UseTableEditorOptions {
  onInsert: (latexCode: string) => void;
  onClose: () => void;
  initialTab?: TableTab | 'matrix';
  initialLatex?: string;
}

function normalizeTab(tab?: TableTab | 'matrix'): TableTab {
  if (tab === 'import' || tab === 'experiments' || tab === 'ai') return tab;
  return 'table';
}

export function useTableEditor({
  onInsert,
  onClose,
  initialTab = 'table',
  initialLatex = '',
}: UseTableEditorOptions) {
  const initialParsed = useMemo(
    () => (initialLatex && initialLatex.trim() ? parseLatexTabular(initialLatex) : null),
    [initialLatex],
  );

  const [tab, setTab] = useState<TableTab>(() =>
    initialParsed ? 'table' : normalizeTab(initialTab),
  );
  const prevInitialTabRef = useRef(initialTab);
  const prevInitialLatexRef = useRef(initialLatex);

  const [rows, setRows] = useState<number>(() => initialParsed?.rows ?? 3);
  const [cols, setCols] = useState<number>(() => initialParsed?.cols ?? 3);
  const [headers, setHeaders] = useState<string[]>(() => initialParsed?.headers ?? ['', '', '']);
  const [cells, setCells] = useState<string[][]>(
    () =>
      initialParsed?.data ?? [
        ['', '', ''],
        ['', '', ''],
        ['', '', ''],
      ],
  );
  const [alignments, setAlignments] = useState<TableAlignment[]>(
    () => initialParsed?.alignments ?? ['c', 'c', 'c'],
  );
  const [style, setStyle] = useState<TableStyle>(() => initialParsed?.style ?? 'booktabs');
  const [merges, setMerges] = useState<TableCellMerge[]>(() => initialParsed?.merges ?? []);
  const [borders, setBorders] = useState<TableBorderConfig>(() =>
    initialParsed
      ? (initialParsed.borders ??
        (initialParsed.style === 'bordered'
          ? { outer: true, innerHorizontal: true, innerVertical: true }
          : { outer: false, innerHorizontal: false, innerVertical: false }))
      : {
          outer: false,
          innerHorizontal: false,
          innerVertical: false,
        },
  );
  const [caption, setCaption] = useState<string>(() => initialParsed?.caption ?? '');
  const [label, setLabel] = useState<string>(() => initialParsed?.label ?? '');
  const [placement, setPlacement] = useState<string>(() => initialParsed?.placement || 'htbp');
  const [centering, setCentering] = useState<boolean>(() =>
    initialParsed ? Boolean(initialParsed.centering) : true,
  );
  const [hasHeader, setHasHeader] = useState<boolean>(() =>
    initialParsed ? Boolean(initialParsed.hasHeaderRow) : true,
  );
  const [importText, setImportText] = useState<string>('');

  useEffect(() => {
    if (prevInitialTabRef.current !== initialTab) {
      prevInitialTabRef.current = initialTab;
      queueMicrotask(() => setTab(normalizeTab(initialTab)));
    }
  }, [initialTab]);

  useEffect(() => {
    if (prevInitialLatexRef.current === initialLatex) return;
    prevInitialLatexRef.current = initialLatex;
    if (!initialLatex || !initialLatex.trim()) return;

    const parsed = parseLatexTabular(initialLatex);
    if (parsed) {
      queueMicrotask(() => {
        setTab('table');
        setRows(parsed.rows);
        setCols(parsed.cols);
        setHeaders(parsed.headers);
        setCells(parsed.data);
        setAlignments(parsed.alignments);
        setStyle(parsed.style);
        setMerges(parsed.merges ?? []);
        setBorders(
          parsed.borders ??
            (parsed.style === 'bordered'
              ? { outer: true, innerHorizontal: true, innerVertical: true }
              : { outer: false, innerHorizontal: false, innerVertical: false }),
        );
        setCaption(parsed.caption ?? '');
        setLabel(parsed.label ?? '');
        if (parsed.placement) setPlacement(parsed.placement);
        setCentering(Boolean(parsed.centering));
        setHasHeader(Boolean(parsed.hasHeaderRow));
      });
    }
  }, [initialLatex]);

  const setDimensions = useCallback((nextRows: number, nextCols: number) => {
    const validRows = Math.max(1, Math.min(50, nextRows));
    const validCols = Math.max(1, Math.min(20, nextCols));

    setRows(validRows);
    setCols(validCols);

    setHeaders((prev) => {
      const next = [...prev];
      while (next.length < validCols) next.push('');
      return next.slice(0, validCols);
    });

    setAlignments((prev) => {
      const next = [...prev];
      while (next.length < validCols) next.push('c');
      return next.slice(0, validCols);
    });

    setCells((prev) => {
      const next = prev.map((row) => {
        const r = [...row];
        while (r.length < validCols) r.push('');
        return r.slice(0, validCols);
      });
      while (next.length < validRows) {
        next.push(Array(validCols).fill(''));
      }
      return next.slice(0, validRows);
    });

    setMerges((prev) =>
      prev
        .filter((m) => m.row < validRows && m.col < validCols)
        .map((m) => ({
          ...m,
          colSpan: Math.min(m.colSpan, validCols - m.col),
        }))
        .filter((m) => m.colSpan >= 2),
    );
  }, []);

  const updateCell = useCallback((row: number, col: number, value: string) => {
    setCells((prev) =>
      prev.map((r, rIdx) => {
        if (rIdx !== row) return r;
        const nextRow = [...r];
        nextRow[col] = value;
        return nextRow;
      }),
    );
  }, []);

  const updateHeader = useCallback((col: number, value: string) => {
    setHeaders((prev) => {
      const next = [...prev];
      next[col] = value;
      return next;
    });
  }, []);

  const cycleAlignment = useCallback((col: number) => {
    const nextAlignMap: Record<TableAlignment, TableAlignment> = {
      l: 'c',
      c: 'r',
      r: 'l',
    };
    setAlignments((prev) => {
      const next = [...prev];
      const current = next[col] || 'c';
      next[col] = nextAlignMap[current];
      return next;
    });
  }, []);

  const addRow = useCallback(
    (afterIndex?: number) => {
      const insertIdx = afterIndex !== undefined ? afterIndex + 1 : rows;
      setRows((prevRows) => prevRows + 1);
      setCells((prev) => {
        const newRow = Array(cols).fill('');
        const targetIdx = afterIndex !== undefined ? afterIndex + 1 : prev.length;
        return [...prev.slice(0, targetIdx), newRow, ...prev.slice(targetIdx)];
      });
      setMerges((prev) =>
        prev.map((m) => (m.row >= insertIdx ? { ...m, row: m.row + 1 } : m)),
      );
    },
    [cols, rows],
  );

  const removeRow = useCallback(
    (index: number) => {
      if (rows <= 1) return;
      setRows((prevRows) => Math.max(1, prevRows - 1));
      setCells((prev) => {
        if (prev.length <= 1) return prev;
        return prev.filter((_, i) => i !== index);
      });
      setMerges((prev) =>
        prev
          .filter((m) => m.row !== index)
          .map((m) => (m.row > index ? { ...m, row: m.row - 1 } : m)),
      );
    },
    [rows],
  );

  const addColumn = useCallback(
    (afterIndex?: number) => {
      const targetIdx = afterIndex !== undefined ? afterIndex + 1 : cols;
      setCols((prev) => prev + 1);

      setHeaders((prev) => [...prev.slice(0, targetIdx), '', ...prev.slice(targetIdx)]);
      setAlignments((prev) => [...prev.slice(0, targetIdx), 'c', ...prev.slice(targetIdx)]);
      setCells((prev) =>
        prev.map((row) => [...row.slice(0, targetIdx), '', ...row.slice(targetIdx)]),
      );

      setMerges((prev) =>
        prev.map((m) => {
          if (targetIdx <= m.col) return { ...m, col: m.col + 1 };
          if (targetIdx > m.col && targetIdx < m.col + m.colSpan) {
            return { ...m, colSpan: m.colSpan + 1 };
          }
          return m;
        }),
      );
    },
    [cols],
  );

  const removeColumn = useCallback(
    (index: number) => {
      if (cols <= 1) return;
      setCols((prev) => Math.max(1, prev - 1));
      setHeaders((prev) => prev.filter((_, i) => i !== index));
      setAlignments((prev) => prev.filter((_, i) => i !== index));
      setCells((prev) => prev.map((row) => row.filter((_, i) => i !== index)));
      setMerges((prev) =>
        prev
          .map((m) => {
            if (index < m.col) return { ...m, col: m.col - 1 };
            if (index >= m.col && index < m.col + m.colSpan) {
              return { ...m, colSpan: m.colSpan - 1 };
            }
            return m;
          })
          .filter((m) => m.colSpan >= 2),
      );
    },
    [cols],
  );

  const mergeCells = useCallback(
    (row: number, startCol: number, endCol: number) => {
      const cStart = Math.max(0, Math.min(startCol, endCol));
      const cEnd = Math.min(cols - 1, Math.max(startCol, endCol));
      const colSpan = cEnd - cStart + 1;
      if (colSpan < 2) return;

      if (row === -1) {
        setHeaders((prev) => {
          const next = [...prev];
          if (!next[cStart]?.trim()) {
            const nonEmpty = next.slice(cStart, cEnd + 1).find((v) => v?.trim());
            if (nonEmpty) next[cStart] = nonEmpty;
          }
          return next;
        });
      } else {
        setCells((prev) =>
          prev.map((r, rIdx) => {
            if (rIdx !== row) return r;
            const next = [...r];
            if (!next[cStart]?.trim()) {
              const nonEmpty = next.slice(cStart, cEnd + 1).find((v) => v?.trim());
              if (nonEmpty) next[cStart] = nonEmpty;
            }
            return next;
          }),
        );
      }

      setMerges((prev) => {
        const remaining = prev.filter(
          (m) => m.row !== row || m.col + m.colSpan - 1 < cStart || m.col > cEnd,
        );
        return [...remaining, { row, col: cStart, colSpan }];
      });
    },
    [cols],
  );

  const unmergeCell = useCallback((row: number, col: number) => {
    setMerges((prev) =>
      prev.filter((m) => !(m.row === row && col >= m.col && col < m.col + m.colSpan)),
    );
  }, []);

  const toggleBorder = useCallback(
    (key: keyof TableBorderConfig) => {
      const next = { ...borders, [key]: !borders[key] };
      setBorders(next);
      setStyle(
        next.outer && next.innerHorizontal && next.innerVertical ? 'bordered' : 'minimal',
      );
    },
    [borders],
  );

  const applyBooktabs = useCallback(() => {
    setStyle('booktabs');
    setBorders({ outer: false, innerHorizontal: false, innerVertical: false });
  }, []);

  const importRaw = useCallback(
    (
      text: string,
      useHeaderSetting = true,
    ): { kind: 'latex' | 'delimited'; rows: number; cols: number } | null => {
      if (!text || !text.trim()) return null;
      const parsed = parseLatexTabular(text);
      if (parsed) {
        setRows(parsed.rows);
        setCols(parsed.cols);
        setHeaders(parsed.headers);
        setCells(parsed.data);
        setAlignments(parsed.alignments);
        setStyle(parsed.style);
        setMerges(parsed.merges ?? []);
        setBorders(
          parsed.borders ??
            (parsed.style === 'bordered'
              ? { outer: true, innerHorizontal: true, innerVertical: true }
              : { outer: false, innerHorizontal: false, innerVertical: false }),
        );
        setCaption(parsed.caption ?? '');
        setLabel(parsed.label ?? '');
        if (parsed.placement) setPlacement(parsed.placement);
        setCentering(Boolean(parsed.centering));
        setHasHeader(Boolean(parsed.hasHeaderRow));
        return { kind: 'latex', rows: parsed.rows, cols: parsed.cols };
      }

      const delimited = parseDelimitedTextToGrid(
        text,
        useHeaderSetting ? hasHeader : true,
      );
      if (delimited.cols > 0 && (delimited.rows > 0 || delimited.headers.length > 0)) {
        setCols(delimited.cols);
        setRows(Math.max(delimited.rows, 1));
        setHeaders(delimited.headers);
        setCells(delimited.data.length > 0 ? delimited.data : [Array(delimited.cols).fill('')]);
        setAlignments(Array(delimited.cols).fill('c'));
        setMerges([]);
        return { kind: 'delimited', rows: delimited.rows, cols: delimited.cols };
      }
      return null;
    },
    [hasHeader],
  );

  const importFromText = useCallback(
    (overrideText?: string): boolean => {
      const sourceText = overrideText !== undefined ? overrideText : importText;
      if (!sourceText.trim()) return false;
      const imported = importRaw(sourceText, true);
      if (!imported) {
        toast.error('Could not parse table data', { id: 'import-table' });
        return false;
      }
      setImportText('');
      return true;
    },
    [importText, importRaw],
  );

  const latex = useMemo(
    () =>
      generateLatexTable({
        rows,
        cols,
        headers,
        data: cells,
        alignments,
        style,
        caption,
        label,
        placement,
        centering,
        hasHeaderRow: hasHeader,
        merges,
        borders,
      }),
    [
      rows,
      cols,
      headers,
      cells,
      alignments,
      style,
      caption,
      label,
      placement,
      centering,
      hasHeader,
      merges,
      borders,
    ],
  );

  const insertTable = useCallback(() => {
    onInsert(latex);
    onClose();
  }, [onInsert, latex, onClose]);

  return {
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
    setDimensions,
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
    importRaw,
    insertTable,
  };
}
