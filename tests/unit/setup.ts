import React from 'react';
import { vi } from 'vitest';
import '@testing-library/jest-dom';
import { ReadableStream, TransformStream, WritableStream } from 'node:stream/web';

interface ToastSpy {
  info: ReturnType<typeof vi.fn>;
  success: ReturnType<typeof vi.fn>;
  error: ReturnType<typeof vi.fn>;
  warning: ReturnType<typeof vi.fn>;
  loading: ReturnType<typeof vi.fn>;
  dismiss: ReturnType<typeof vi.fn>;
}

interface GlobalNavigationMock {
  params: Record<string, string>;
  pathname: string;
  router: {
    push: ReturnType<typeof vi.fn>;
    replace: ReturnType<typeof vi.fn>;
    prefetch: ReturnType<typeof vi.fn>;
    back: ReturnType<typeof vi.fn>;
    forward: ReturnType<typeof vi.fn>;
    refresh: ReturnType<typeof vi.fn>;
  };
}

interface MockActiveDocumentState {
  isLoading: boolean;
  activePage: { id: string; title: string; content: string };
  isAssetTab: boolean;
  displayPage: { id: string; title: string; content: string };
  pageId: string;
  fileId: string;
  selectedAsset: unknown;
  selectFile: ReturnType<typeof vi.fn>;
  parentPage: unknown;
  childFiles: Array<{ id: string; title: string; content: string }>;
}

interface GlobalReviewMocks {
  mockComments: unknown[];
  mockSuggestions: unknown[];
  mockMutateUpdate: ReturnType<typeof vi.fn>;
  mockMutateResolve: ReturnType<typeof vi.fn>;
  mockMutateDelete: ReturnType<typeof vi.fn>;
  mockMutateDeleteReply: ReturnType<typeof vi.fn>;
  mockMutateAddReply: ReturnType<typeof vi.fn>;
  mockMutateCreate: ReturnType<typeof vi.fn>;
  mockMutateAcceptSuggestion: ReturnType<typeof vi.fn>;
  mockMutateRejectSuggestion: ReturnType<typeof vi.fn>;
  mockMutateAcceptAll: ReturnType<typeof vi.fn>;
  mockMutateRejectAll: ReturnType<typeof vi.fn>;
}

declare global {
  var __globalToast: ToastSpy;
  var __globalNavigation: GlobalNavigationMock;
  var __mockActiveDocument: MockActiveDocumentState;
  var __reviewMocks: GlobalReviewMocks;
}

if (typeof globalThis.ReadableStream === 'undefined') {
  Reflect.set(globalThis, 'ReadableStream', ReadableStream);
}
if (typeof globalThis.TransformStream === 'undefined') {
  Reflect.set(globalThis, 'TransformStream', TransformStream);
}
if (typeof globalThis.WritableStream === 'undefined') {
  Reflect.set(globalThis, 'WritableStream', WritableStream);
}

if (typeof globalThis.DOMMatrix === 'undefined') {
  class MockDOMMatrix {
    a = 1;
    b = 0;
    c = 0;
    d = 1;
    e = 0;
    f = 0;
    m11 = 1;
    m12 = 0;
    m13 = 0;
    m14 = 0;
    m21 = 0;
    m22 = 1;
    m23 = 0;
    m24 = 0;
    m31 = 0;
    m32 = 0;
    m33 = 1;
    m34 = 0;
    m41 = 0;
    m42 = 0;
    m43 = 0;
    m44 = 1;
    is2D = true;
    isIdentity = true;
    multiply() {
      return this;
    }
    translate() {
      return this;
    }
    scale() {
      return this;
    }
    transformPoint<T>(point: T): T {
      return point;
    }
  }
  Reflect.set(globalThis, 'DOMMatrix', MockDOMMatrix);
}

if (typeof Reflect.get(globalThis, 'Path2D') === 'undefined') {
  Reflect.set(globalThis, 'Path2D', class MockPath2D {});
}

if (typeof window !== 'undefined') {
  if (!window.matchMedia) {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => true,
      }),
    });
  }

  if (!window.ResizeObserver) {
    class MockResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    Reflect.set(window, 'ResizeObserver', MockResizeObserver);
  }

  if (!window.HTMLElement.prototype.scrollIntoView) {
    window.HTMLElement.prototype.scrollIntoView = function () {};
  }
  if (!window.HTMLElement.prototype.hasPointerCapture) {
    window.HTMLElement.prototype.hasPointerCapture = function () {
      return false;
    };
  }
  if (!window.HTMLElement.prototype.setPointerCapture) {
    window.HTMLElement.prototype.setPointerCapture = function () {};
  }
  if (!window.HTMLElement.prototype.releasePointerCapture) {
    window.HTMLElement.prototype.releasePointerCapture = function () {};
  }
}

// Global fetch fallback to guarantee network isolation across unit test suites
const existingFetchFlag =
  typeof globalThis.fetch === 'function'
    ? Reflect.get(globalThis.fetch, '_isMockFunction')
    : false;
if (typeof globalThis.fetch === 'undefined' || !existingFetchFlag) {
  const defaultMockFetch = vi.fn().mockImplementation(async () => {
    return new Response(
      JSON.stringify({ ok: true, data: {}, items: [], collections: [], pagination: {} }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  });
  Reflect.set(defaultMockFetch, '_isMockFunction', true);
  Reflect.set(globalThis, 'fetch', defaultMockFetch);
}

// Global react-pdf mock for jsdom environment
vi.mock('react-pdf', () => ({
  Document: ({
    children,
    onLoadSuccess,
  }: {
    children?: React.ReactNode;
    onLoadSuccess?: (doc: { numPages: number }) => void;
  }) => {
    React.useEffect(() => {
      onLoadSuccess?.({ numPages: 2 });
    }, [onLoadSuccess]);
    return React.createElement('div', { 'data-testid': 'mock-pdf-document' }, children);
  },
  Page: ({ pageNumber }: { pageNumber: number }) =>
    React.createElement(
      'div',
      { 'data-testid': `mock-pdf-page-${pageNumber}`, style: { width: 600, height: 800 } },
      `Page Content ${pageNumber}`,
    ),
  pdfjs: {
    GlobalWorkerOptions: {
      workerSrc: '',
    },
  },
}));

// Global mocks initialized before any hoisted vi.mock calls
const { globalToast, globalNavigation, globalReviewMocks } = vi.hoisted(() => {
  const toastSpy: ToastSpy = {
    info: vi.fn(),
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    loading: vi.fn(),
    dismiss: vi.fn(),
  };
  globalThis.__globalToast = toastSpy;

  const navMock: GlobalNavigationMock = {
    params: { projectId: 'proj-123', pageId: 'doc-1' },
    pathname: '/editor/proj-123',
    router: {
      push: vi.fn(),
      replace: vi.fn(),
      prefetch: vi.fn(),
      back: vi.fn(),
      forward: vi.fn(),
      refresh: vi.fn(),
    },
  };
  globalThis.__globalNavigation = navMock;

  const defaultDoc: MockActiveDocumentState = {
    isLoading: false,
    activePage: {
      id: 'doc-1',
      title: 'main.tex',
      content: '\\section{Introduction}\nThis is LaTeX source code.',
    },
    isAssetTab: false,
    displayPage: {
      id: 'doc-1',
      title: 'main.tex',
      content: '\\section{Introduction}\nThis is LaTeX source code.',
    },
    pageId: 'doc-1',
    fileId: 'doc-1',
    selectedAsset: null,
    selectFile: vi.fn(),
    parentPage: null,
    childFiles: [
      {
        id: 'doc-1',
        title: 'main.tex',
        content: '\\section{Introduction}\nThis is LaTeX source code.',
      },
      {
        id: 'doc-bib',
        title: 'ref.bib',
        content: '@article{einstein, author={A. Einstein}}',
      },
    ],
  };
  globalThis.__mockActiveDocument = { ...defaultDoc };

  const reviewMocks: GlobalReviewMocks = {
    mockComments: [],
    mockSuggestions: [],
    mockMutateUpdate: vi.fn(),
    mockMutateResolve: vi.fn(),
    mockMutateDelete: vi.fn(),
    mockMutateDeleteReply: vi.fn(),
    mockMutateAddReply: vi.fn(),
    mockMutateCreate: vi.fn(),
    mockMutateAcceptSuggestion: vi.fn(),
    mockMutateRejectSuggestion: vi.fn(),
    mockMutateAcceptAll: vi.fn(),
    mockMutateRejectAll: vi.fn(),
  };
  globalThis.__reviewMocks = reviewMocks;

  return {
    globalToast: toastSpy,
    globalNavigation: navMock,
    globalReviewMocks: reviewMocks,
  };
});

vi.mock('sonner', () => ({
  toast: globalToast,
  Toaster: () => null,
}));

vi.mock('next/navigation', () => ({
  useRouter: () => globalNavigation.router,
  usePathname: () => globalNavigation.pathname,
  useSearchParams: () => new URLSearchParams(),
  useParams: () => globalNavigation.params,
}));

vi.mock('@/features/editor/core/queries/useActiveDocument', () => ({
  useActiveDocument: () => globalThis.__mockActiveDocument,
}));

vi.mock('@/features/editor/subsystems/review/ui/hooks/useComments', () => ({
  usePageComments: () => ({ data: globalReviewMocks.mockComments, isLoading: false, isError: false }),
  useResolveComment: () => ({ mutate: globalReviewMocks.mockMutateResolve, isPending: false }),
  useDeleteComment: () => ({ mutate: globalReviewMocks.mockMutateDelete, isPending: false }),
  useDeleteReply: () => ({ mutate: globalReviewMocks.mockMutateDeleteReply, isPending: false }),
  useUpdateReply: () => ({ mutate: vi.fn(), isPending: false }),
  useAddReply: () => ({ mutate: globalReviewMocks.mockMutateAddReply, isPending: false }),
  useCreateComment: () => ({ mutate: globalReviewMocks.mockMutateCreate, isPending: false }),
  useUpdateComment: () => ({ mutate: globalReviewMocks.mockMutateUpdate, isPending: false }),
  commentKeys: { all: ['page-comments'], byPage: () => ['page-comments'] },
}));

vi.mock('@/features/editor/subsystems/review/ui/hooks/useSuggestions', () => ({
  usePageSuggestions: () => ({ data: globalReviewMocks.mockSuggestions, isLoading: false, isError: false }),
  useAcceptSuggestion: () => ({ mutate: globalReviewMocks.mockMutateAcceptSuggestion, isPending: false }),
  useRejectSuggestion: () => ({ mutate: globalReviewMocks.mockMutateRejectSuggestion, isPending: false }),
  useAcceptAllSuggestions: () => ({ mutate: globalReviewMocks.mockMutateAcceptAll, isPending: false }),
  useRejectAllSuggestions: () => ({ mutate: globalReviewMocks.mockMutateRejectAll, isPending: false }),
  useCreateSuggestion: () => ({ mutate: vi.fn(), isPending: false }),
  suggestionKeys: { all: ['page-suggestions'], byPage: () => ['page-suggestions'] },
}));


