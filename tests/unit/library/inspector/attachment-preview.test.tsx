import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { itemSchema } from '@/features/library/types/items.types';

vi.mock('react-pdf', () => ({
  Document: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  Page: () => <div />,
}));

vi.mock('@/features/library/subsystems/reader/core/use-reader', () => ({
  usePdf: () => ({
    blobUrl: null,
    isLoading: false,
    error: null,
    retry: vi.fn(),
  }),
}));

import { PdfPagePreview } from '@/features/library/ui/inspector/PdfPagePreview';

describe('Attachment preview interaction', () => {
  it('opens Reader from the attachment card without a Load Preview action', () => {
    const onOpenReader = vi.fn();
    const paper = itemSchema.parse({
      id: 'paper-1',
      title: 'Deep Residual Learning for Image Recognition',
      filename: 'paper.pdf',
    });

    render(
      <PdfPagePreview
        paper={paper}
        paperUrl="/api/files/paper.pdf"
        onOpenReader={onOpenReader}
      />,
    );

    expect(screen.queryByRole('button', { name: /load preview/i })).toBeNull();
    expect(screen.queryByText('Open this document in Reader')).toBeNull();

    const card = screen.getByRole('button', { name: /open .* in reader/i });
    fireEvent.keyDown(card, { key: 'Enter' });

    expect(onOpenReader).toHaveBeenCalledTimes(1);
  });
});
