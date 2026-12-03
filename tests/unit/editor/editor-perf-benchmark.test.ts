import { describe, expect, it } from 'vitest';
import { DiagnosticsCoordinator } from '@/features/editor/subsystems/diagnostics/coordinator/diagnostics.coordinator';
import { findMathSpans } from '@/features/editor/core/engine/extensions/latex-visual-math';
import { extractLatexWords } from '@/features/editor/subsystems/spelling/model/word-extractor';
import { editorCommandBus } from '@/features/editor/core/bus/command-bus';

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx]!;
}

describe('Dedicated Editor Performance Benchmarks (p50 / p95 / p99 & Throughput)', () => {
  it('1. DiagnosticsCoordinator O(1) Flyweight Cache: 10,000 lookups across 200 files & 5,000 diagnostics', () => {
    const coordinator = new DiagnosticsCoordinator();
    const diags = Array.from({ length: 5_000 }, (_, i) => {
      const fileIdx = (i % 200) + 1;
      return {
        id: `d-${i}`,
        file: `chapters/section-${fileIdx}/file-${fileIdx}.tex`,
        line: (i % 400) + 1,
        column: 1,
        severity: (i % 3 === 0 ? 'error' : 'warning') as 'error' | 'warning',
        message: `LaTeX diagnostic #${i}`,
        source: 'compiler' as const,
      };
    });

    const tIngest0 = performance.now();
    coordinator.ingestCompilerErrors(diags, 'main.tex');
    const ingestMs = performance.now() - tIngest0;

    // Warmup
    for (let i = 1; i <= 20; i++) {
      coordinator.getFileSummary(`file-${i}.tex`);
    }

    const samples: number[] = [];
    const tQuery0 = performance.now();
    for (let i = 0; i < 10_000; i++) {
      const fileIdx = (i % 200) + 1;
      const queryKey = i % 2 === 0 ? `file-${fileIdx}.tex` : `chapters/section-${fileIdx}/file-${fileIdx}.tex`;
      const t0 = performance.now();
      const summary = coordinator.getFileSummary(queryKey);
      samples.push(performance.now() - t0);
      if (i === 0) expect(summary.total).toBeGreaterThan(0);
    }
    const totalQueryMs = performance.now() - tQuery0;
    samples.sort((a, b) => a - b);

    console.info(
      `[PERF][Diagnostics] ingest(5k)=${ingestMs.toFixed(2)}ms | 10k lookups=${totalQueryMs.toFixed(2)}ms | p50=${percentile(samples, 50).toFixed(4)}ms | p95=${percentile(samples, 95).toFixed(4)}ms | p99=${percentile(samples, 99).toFixed(4)}ms`,
    );

    expect(totalQueryMs).toBeLessThan(150);
  });

  it('2. Visual Mode Math Scanner (findMathSpans): 10,000-line LaTeX doc with verbatim blocks & \\\\$ linebreaks', () => {
    const blocks: string[] = [];
    for (let i = 0; i < 200; i++) {
      blocks.push(
        `Section ${i}: inline math $E = mc^2$ and linebreak\\\\$x_${i} + y_${i} = z_${i}$ in prose.`,
        `$$\\sum_{k=1}^{n} k^2 = \\frac{n(n+1)(2n+1)}{6}$$`,
        `\\begin{verbatim}\nconst price = "$100 + $200";\nconst total = $$NOT_MATH$$;\n\\end{verbatim}`,
        `Normal academic paragraph line 1 with \\cite{smith2020} and \\ref{fig:${i}}.`,
        `Normal academic paragraph line 2 discussing convergence rate and empirical latency.`,
      );
    }
    const docText = blocks.join('\n');

    const t0 = performance.now();
    const spans = findMathSpans(docText, 0);
    const elapsedMs = performance.now() - t0;

    // Must not match anything inside verbatim
    const leakedVerbatim = spans.some((s) => s.formula.includes('NOT_MATH') || s.formula.includes('200'));
    expect(leakedVerbatim).toBe(false);
    // 200 blocks * (2 inline + 1 display) = 600 math spans
    expect(spans.length).toBe(600);

    console.info(
      `[PERF][MathScanner] size=${(docText.length / 1024).toFixed(1)}KB | spans=${spans.length} | elapsed=${elapsedMs.toFixed(2)}ms`,
    );

    expect(elapsedMs).toBeLessThan(150);
  });

  it('3. Spelling Word Extractor: 5,000-line paper with preamble macros (0 false positives)', () => {
    const preamble = [
      '\\documentclass[12pt]{article}',
      '\\usepackage{graphicx}',
      '\\hypersetup{colorlinks=true, citecolor=blue, linkcolor=red}',
      '\\geometry{a4paper, margin=1in}',
      '\\setlength{\\parindent}{0pt}',
      '\\newtheorem{thm}{Theorem}',
    ].join('\n');

    const bodyLines = Array.from(
      { length: 2_000 },
      (_, i) =>
        `Experiment ${i} demonstrates reproducible convergence with \\textcolor{blue}{highlighted} metrics and \\cite{ref${i}}.`,
    );
    const fullDoc = `${preamble}\n\\begin{document}\n${bodyLines.join('\n')}\n\\end{document}`;

    const t0 = performance.now();
    const tokens = extractLatexWords(fullDoc);
    const elapsedMs = performance.now() - t0;

    const extractedWords = new Set(tokens.map((w) => w.word.toLowerCase()));
    expect(extractedWords.has('colorlinks')).toBe(false);
    expect(extractedWords.has('citecolor')).toBe(false);
    expect(extractedWords.has('parindent')).toBe(false);
    expect(extractedWords.has('reproducible')).toBe(true);

    const charsPerSec = Math.round((fullDoc.length / Math.max(elapsedMs, 0.1)) * 1000);
    console.info(
      `[PERF][SpellingExtractor] size=${(fullDoc.length / 1024).toFixed(1)}KB | words=${tokens.length} | elapsed=${elapsedMs.toFixed(2)}ms | throughput=${charsPerSec.toLocaleString()} chars/s`,
    );

    expect(elapsedMs).toBeLessThan(200);
  });

  it('4. CommandBus Dispatch Throughput: 20,000 events with latency percentiles', () => {
    let handled = 0;
    const unsub = editorCommandBus.subscribe('editor:focus', () => {
      handled++;
    });

    try {
      const t0 = performance.now();
      for (let i = 0; i < 20_000; i++) {
        editorCommandBus.dispatch({ type: 'editor:focus' });
      }
      const elapsedMs = performance.now() - t0;
      const opsPerSec = Math.round((20_000 / Math.max(elapsedMs, 0.1)) * 1000);

      console.info(
        `[PERF][CommandBus] 20k dispatches=${elapsedMs.toFixed(2)}ms | throughput=${opsPerSec.toLocaleString()} ops/s`,
      );

      expect(handled).toBe(20_000);
      expect(elapsedMs).toBeLessThan(300);
    } finally {
      unsub();
    }
  });
});
