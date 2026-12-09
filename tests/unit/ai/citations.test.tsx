import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  buildCitationCatalog,
  cleanSourceSnippet,
  formatSourceOrigin,
  preprocessCitationMarkdown,
} from '@/features/ai/ui/parts/citations';
import { SourcesPart } from '@/features/ai/ui/parts/SourcesPart';
import { MessageParts } from '@/features/ai/ui/parts/MessageParts';
import type { FluxMessage, SourceItem } from '@/features/ai/types/message';

afterEach(() => {
  cleanup();
});

describe('preprocessCitationMarkdown', () => {
  const byIndex = new Map<number, SourceItem>([
    [1, { index: 1, title: 'ResNet.pdf', source: 'doc-1 (p.2)', page: 2 }],
    [2, { index: 2, title: 'ResNet.pdf', source: 'doc-1 (p.6)', page: 6 }],
    [6, { index: 6, title: 'ResNet.pdf', source: 'doc-1 (p.6)', page: 6 }],
  ]);

  it('converts canonical [[cite:6]] and [[cite:1, 2]] markers into internal citation links', () => {
    const multiDocMap = new Map<number, SourceItem>([
      [1, { index: 1, title: 'ResNet.pdf', source: 'doc-1 (p.2)', page: 2 }],
      [2, { index: 2, title: 'Attention.pdf', source: 'doc-2 (p.4)', page: 4 }],
      [6, { index: 6, title: 'ResNet.pdf', source: 'doc-1 (p.6)', page: 6 }],
    ]);
    const out = preprocessCitationMarkdown(
      'ResNet-56 đạt lỗi 6.97% [[cite:6]] và dùng shortcut [[cite:1, 2]].',
      { byIndex: multiDocMap, isStreaming: false },
    );
    expect(out).toContain('[6](#flux-cite-6)');
    expect(out).toContain('[1](#flux-cite-1) [2](#flux-cite-2)');
    expect(out).not.toContain('[[cite:');
  });

  it('strips partial trailing [[cite markers only while streaming', () => {
    const streaming = preprocessCitationMarkdown(
      'Đang trình bày kết quả [[cit',
      { byIndex, isStreaming: true },
    );
    expect(streaming).toBe('Đang trình bày kết quả ');

    const finished = preprocessCitationMarkdown(
      'Kết quả [[cite:99]] chưa có nguồn.',
      { byIndex, isStreaming: false },
    );
    expect(finished).toBe('Kết quả chưa có nguồn.');
  });

  it('keeps orphan punctuation tidy and tightens space before punctuation after citations', () => {
    const out = preprocessCitationMarkdown(
      'Dữ liệu bổ sung [[cite:99]]. Tiếp theo [[cite:6]] .',
      { byIndex, isStreaming: false },
    );
    expect(out).toBe('Dữ liệu bổ sung. Tiếp theo [6](#flux-cite-6).');
  });

  it('collapses consecutive citations resolving to the same document while preserving distinct documents', () => {
    const docMap = new Map<number, SourceItem>([
      [1, { index: 1, title: 'ResNet.pdf', source: 'doc-1 (p.7)', page: 7 }],
      [3, { index: 3, title: 'Attention.pdf', source: 'doc-2 (p.9)', page: 9 }],
      [4, { index: 4, title: 'Attention.pdf', source: 'doc-2 (p.9)', page: 9 }],
      [5, { index: 5, title: 'Attention.pdf', source: 'doc-2 (p.10)', page: 10 }],
    ]);

    const legacyOut = preprocessCitationMarkdown(
      'Các đoạn [1], [3], [4], [5] liên quan.',
      { byIndex: docMap, isStreaming: false },
    );
    expect(legacyOut).toBe('Các đoạn [1](#flux-cite-1), [3](#flux-cite-3) liên quan.');

    const canonicalOut = preprocessCitationMarkdown(
      'Kết luận [[cite:1]][[cite:3]][[cite:4]][[cite:5]] .',
      { byIndex: docMap, isStreaming: false },
    );
    expect(canonicalOut).toBe('Kết luận [1](#flux-cite-1)[3](#flux-cite-3).');
  });

  it('preserves code blocks, inline code, math, and regular links verbatim', () => {
    const input = [
      'Inline code `[[cite:6]]` and math $a[1] + x_[[cite:2]]$ and [site](https://example.com).',
      '```ts',
      'const x = arr[[cite:1]];',
      '```',
      'Prose [[cite:6]].',
    ].join('\n');

    const out = preprocessCitationMarkdown(input, { byIndex, isStreaming: false });
    expect(out).toContain('`[[cite:6]]`');
    expect(out).toContain('$a[1] + x_[[cite:2]]$');
    expect(out).toContain('[site](https://example.com)');
    expect(out).toContain('const x = arr[[cite:1]];');
    expect(out).toContain('Prose [6](#flux-cite-6).');
  });

  it('falls back to legacy [2] brackets while keeping out-of-range paper refs like Maxout [9] literal', () => {
    const out = preprocessCitationMarkdown(
      'Thấp hơn Maxout [9] và NIN [25] trên CIFAR-10 [2].',
      { byIndex, isStreaming: false },
    );
    expect(out).toContain('Maxout [9]');
    expect(out).toContain('NIN [25]');
    expect(out).toContain('[2](#flux-cite-2).');
    expect(out).not.toContain('#flux-cite-9');
  });
  it('preserves consecutive citations across distinct papers sharing the same hostname (e.g. doi.org)', () => {
    const doiMap = new Map<number, SourceItem>([
      [
        1,
        {
          index: 1,
          title: 'Paper A',
          url: 'https://doi.org/10.1038/s41586-025-00001-1',
        },
      ],
      [
        2,
        {
          index: 2,
          title: 'Paper B',
          url: 'https://doi.org/10.1145/3600000.3600001',
        },
      ],
    ]);

    const out = preprocessCitationMarkdown(
      'Hai nghiên cứu gần đây [[cite:1]][[cite:2]] đều xác nhận.',
      { byIndex: doiMap, isStreaming: false },
    );
    expect(out).toContain('[1](#flux-cite-1)');
    expect(out).toContain('[2](#flux-cite-2)');
  });
});

describe('formatSourceOrigin & buildCitationCatalog', () => {
  it('extracts concise DOI, arXiv ID, publisher hostname, or document label', () => {
    expect(
      formatSourceOrigin({
        title: 'Uganda Hypertension Paper',
        url: 'https://doi.org/10.1371/journal.pone.0318234',
      }),
    ).toBe('10.1371/journal.pone.0318…');

    expect(
      formatSourceOrigin({
        title: 'ResNet Paper',
        url: 'https://www.arxiv.org/abs/1512.03385',
      }),
    ).toBe('arXiv:1512.03385');

    expect(
      formatSourceOrigin({
        title: 'Nature Study',
        url: 'https://www.nature.com/articles/s41586-025-00001-1',
      }),
    ).toBe('nature.com');

    expect(
      formatSourceOrigin({
        title: 'Notes.md',
        source: 'doc-3',
      }),
    ).toBe('Notes.md');
  });

  it('assigns consistent 1..N document numbers across inline badges and catalog entries', () => {
    const catalog = buildCitationCatalog([
      { index: 6, title: 'ResNet.pdf', source: 'doc-1 (p.6)', page: 6 },
      { index: 2, title: 'ResNet.pdf', source: 'doc-1 (p.2)', page: 2 },
      {
        index: 9,
        title: 'Attention.pdf',
        url: 'https://arxiv.org/abs/1706.03762',
      },
    ]);
    expect(catalog.entries).toHaveLength(2);
    expect(catalog.displayNumberByIndex.get(6)).toBe(1);
    expect(catalog.displayNumberByIndex.get(2)).toBe(1);
    expect(catalog.displayNumberByIndex.get(9)).toBe(2);
    expect(catalog.byIndex.get(6)?.page).toBe(6);
    expect(catalog.byIndex.get(1)).toBeUndefined();
  });
});

describe('MessageParts interactive inline citations', () => {
  it('renders source attribution header pill above prose and numbered inline badge for [[cite:6]]', () => {
    const sources: SourceItem[] = [
      {
        index: 6,
        title: 'He_Deep_Residual_Learning_CVPR_2016_paper.pdf',
        source: 'doc-1 (p.6)',
        page: 6,
        snippet:
          '|method|Col2|error (%)|\n|---|---|---|\n|Maxout [9]<br>NIN [25]|Maxout [9]<br>NIN [25]|9.38<br>8.81<br',
      },
    ];
    const message: FluxMessage = {
      id: 'msg-1',
      role: 'assistant',
      content: 'ResNet-56 tốt hơn Maxout [9] trên CIFAR-10 [[cite:6]].',
      parts: [
        {
          type: 'text',
          text: 'ResNet-56 tốt hơn Maxout [9] trên CIFAR-10 [[cite:6]].',
        },
        {
          type: 'sources',
          sources,
        },
      ],
      sources,
    };

    render(<MessageParts message={message} />);

    // Raw marker and legacy badges must never leak into rendered text
    expect(document.body.textContent).not.toContain('[[cite:');
    expect(document.body.textContent).not.toContain('Citation Backed');
    expect(document.body.textContent).not.toContain('RAG Verified');
    expect(document.body.textContent).toContain('Maxout [9]');

    const headerToggle = screen.getByRole('button', {
      name: /Read 1 source/i,
    });
    const inlineTrigger = screen.getByRole('button', {
      name: /View source: He_Deep_Residual_Learning_CVPR_2016_paper\.pdf/i,
    });
    expect(inlineTrigger.textContent).toBe('1');
    expect(
      Boolean(
        headerToggle.compareDocumentPosition(inlineTrigger) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    fireEvent.click(inlineTrigger);

    expect(screen.getByText('Page 6')).toBeTruthy();
    expect(
      screen.getByText(/Maxout \[9\]; NIN \[25\] · 9\.38; 8\.81/),
    ).toBeTruthy();
    expect(document.body.textContent).not.toContain('<br');
  });
});

describe('SourcesPart & cleanSourceSnippet', () => {
  it('cleans pymupdf4llm table syntax, <br> tags, repeated merged cells, and mid-paren cutoffs', () => {
    const raw = [
      '|method|Col2|Col3|error (%)|',
      '|---|---|---|---|',
      '|Maxout [9]<br>NIN [25]<br>DSN [24]|Maxout [9]<br>NIN [25]<br>DSN [24]|Maxout [9]<br>NIN [25]<br>DSN [24]|9.38<br>8.81<br>8.22|',
      '||# layers|# params||',
      '|FitNet [34]<br>Highway [41, 42]|19<br>19|2.5M<br>2.3M<br',
    ].join('\n');

    const cleaned = cleanSourceSnippet(raw);
    expect(cleaned).not.toContain('<br');
    expect(cleaned).not.toContain('|---|');
    expect(cleaned).not.toContain('Col2');
    expect(cleaned).toContain(
      'Maxout [9]; NIN [25]; DSN [24] · 9.38; 8.81; 8.22',
    );
    expect(cleaned).toContain('FitNet [34]; Highway [41, 42] · 19; 19 · 2.5M; 2.3M');
    expect(cleaned.match(/Maxout \[9\]/g)?.length).toBe(1);

    const midParen =
      'The study included 26,031 participants (6,8';
    expect(cleanSourceSnippet(midParen)).toBe(
      'The study included 26,031 participants…',
    );

    const midWordHardSlice =
      'Introduction Hypertension is a leading driver of cardiovascular disease globally, accounting for over 10.8 million deaths each year. In sub-Saharan Africa, more than 46% of adults are hypertensive, yet diagnosis and control rates remain critically low. In Uganda, the 2023 WHO STE';
    expect(cleanSourceSnippet(midWordHardSlice)).toBe(
      'Hypertension is a leading driver of cardiovascular disease globally, accounting for over 10.8 million deaths each year. In sub-Saharan Africa, more than 46% of adults are hypertensive, yet diagnosis and control rates remain critically low.',
    );
  });

  it('renders collapsed by default and groups repeated chunks from the same PDF when expanded', () => {
    const title = 'He_Deep_Residual_Learning_CVPR_2016_paper.pdf';
    const sources: SourceItem[] = [
      {
        title,
        source: 'doc-1 (p.6)',
        page: 6,
        snippet:
          '|method|Col2|error (%)|\n|---|---|---|\n|Maxout [9]<br>NIN [25]|Maxout [9]<br>NIN [25]|9.38<br>8.81<br',
      },
      {
        title,
        source: 'doc-1 (p.2)',
        page: 2,
        snippet: '## Residual Learning\nDeep residual nets optimize residual functions.',
      },
      {
        title,
        source: 'doc-1 (p.6)',
        page: 6,
        snippet: 'ResNet-110 achieves 6.43% error on CIFAR-10.',
      },
      {
        title,
        source: 'doc-1 (p.6)',
        page: 6,
        snippet: 'ResNet-1202 has 19.4M parameters.',
      },
      {
        title,
        source: 'doc-1 (p.2)',
        page: 2,
        snippet: 'Shortcut connections add neither extra parameter nor complexity.',
      },
      {
        title,
        source: 'doc-1 (p.2)',
        page: 2,
        snippet: '### Architecture\nVGG-19 inspired 3x3 convolutional layers.',
      },
    ];

    render(<SourcesPart sources={sources} />);

    const headerToggle = screen.getByRole('button', {
      name: /Read 1 source/i,
    });
    expect(headerToggle.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(headerToggle);
    expect(headerToggle.getAttribute('aria-expanded')).toBe('true');

    const docButton = screen.getByRole('button', {
      name: /1\s*He_Deep_Residual_Learning_CVPR_2016_paper\.pdf\s*p\. 2, 6/i,
    });
    expect(docButton.textContent).toContain('p. 2, 6');

    fireEvent.click(docButton);

    expect(screen.getByText('6 excerpts')).toBeTruthy();
    expect(screen.getAllByText('Page 2')).toHaveLength(1);
    expect(screen.getAllByText('Page 6')).toHaveLength(1);
    expect(
      screen.getByText(/Maxout \[9\]; NIN \[25\] · 9\.38; 8\.81/),
    ).toBeTruthy();
    expect(document.body.textContent).not.toContain('<br');
    expect(document.body.textContent).not.toContain('|---|');
  });
});
