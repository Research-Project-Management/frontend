import { bench, describe } from 'vitest';
import { DiagnosticsCoordinator } from '@/features/editor/subsystems/diagnostics/coordinator/diagnostics.coordinator';
import { findMathSpans } from '@/features/editor/core/engine/extensions/latex-visual-math';
import { extractLatexWords } from '@/features/editor/subsystems/spelling/model/word-extractor';
import { editorCommandBus } from '@/features/editor/core/bus/command-bus';

// 1. Pre-seed DiagnosticsCoordinator with 5,000 diagnostics across 200 files
const diagCoordinator = new DiagnosticsCoordinator();
diagCoordinator.ingestCompilerErrors(
  Array.from({ length: 5_000 }, (_, i) => {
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
  }),
  'main.tex',
);

// 2. Realistic 74KB LaTeX document with inline math, \\$ linebreaks, display math & verbatim blocks
const sampleLatexDoc = Array.from({ length: 200 }, (_, i) =>
  [
    `Section ${i}: inline math $E = mc^2$ and linebreak\\\\$x_${i} + y_${i} = z_${i}$ in prose.`,
    `$$\\sum_{k=1}^{n} k^2 = \\frac{n(n+1)(2n+1)}{6}$$`,
    `\\begin{verbatim}\nconst price = "$100 + $200";\nconst total = $$NOT_MATH$$;\n\\end{verbatim}`,
    `Experiment ${i} demonstrates reproducible convergence with \\textcolor{blue}{highlighted} metrics and \\cite{ref${i}}.`,
  ].join('\n'),
).join('\n');

let diagIdx = 0;

describe('Flux Editor — Vitest Bench (tinybench) Statistical Suite', () => {
  bench('DiagnosticsCoordinator.getFileSummary (O(1) Flyweight cache, 5k diags / 200 files)', () => {
    const fileIdx = (diagIdx++ % 200) + 1;
    diagCoordinator.getFileSummary(`file-${fileIdx}.tex`);
  });

  bench('Visual Mode Math Scanner (findMathSpans, 74KB + 200 verbatim blocks)', () => {
    findMathSpans(sampleLatexDoc, 0);
  });

  bench('Spelling Word Extractor (extractLatexWords, 74KB + preamble/macros)', () => {
    extractLatexWords(sampleLatexDoc);
  });

  bench('CommandBus.dispatch (editor:focus)', () => {
    editorCommandBus.dispatch({ type: 'editor:focus' });
  });
});
