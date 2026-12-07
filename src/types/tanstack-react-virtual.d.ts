declare module '@tanstack/react-virtual' {
  export type PartialKeys<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

  export interface ScrollToOptions {
    align?: 'start' | 'center' | 'end' | 'auto';
    behavior?: 'auto' | 'smooth';
  }

  export interface VirtualItem {
    key: string | number;
    index: number;
    start: number;
    end: number;
    size: number;
    lane: number;
  }

  export interface VirtualizerOptions<
    TScrollElement extends Element | Window = Element,
    TItemElement extends Element = Element,
  > {
    count: number;
    getScrollElement: () => TScrollElement | null;
    estimateSize: (index: number) => number;
    overscan?: number;
    horizontal?: boolean;
    enabled?: boolean;
    paddingStart?: number;
    paddingEnd?: number;
    getItemKey?: (index: number) => string | number;
    onChange?: (
      instance: Virtualizer<TScrollElement, TItemElement>,
      sync: boolean,
    ) => void;
    observeElementRect: (
      instance: Virtualizer<TScrollElement, TItemElement>,
      cb: (rect: { width: number; height: number }) => void,
    ) => void | (() => void);
    observeElementOffset: (
      instance: Virtualizer<TScrollElement, TItemElement>,
      cb: (offset: number, isScrolling: boolean) => void,
    ) => void | (() => void);
    scrollToFn: (
      offset: number,
      options: { adjustments?: number; behavior?: 'auto' | 'smooth' },
      instance: Virtualizer<TScrollElement, TItemElement>,
    ) => void;
  }

  export class Virtualizer<
    TScrollElement extends Element | Window = Element,
    TItemElement extends Element = Element,
  > {
    constructor(options: VirtualizerOptions<TScrollElement, TItemElement>);
    setOptions(options: VirtualizerOptions<TScrollElement, TItemElement>): void;
    getVirtualItems(): VirtualItem[];
    getTotalSize(): number;
    scrollToIndex(index: number, options?: ScrollToOptions): void;
    scrollToOffset(offset: number, options?: ScrollToOptions): void;
    measureElement: (element: TItemElement | null | undefined) => void;
    _didMount(): () => void;
    _willUpdate(): void;
  }

  export function observeElementRect<T extends Element>(
    instance: Virtualizer<T, any>,
    cb: (rect: { width: number; height: number }) => void,
  ): void | (() => void);

  export function observeElementOffset<T extends Element>(
    instance: Virtualizer<T, any>,
    cb: (offset: number, isScrolling: boolean) => void,
  ): void | (() => void);

  export function elementScroll<T extends Element>(
    offset: number,
    options: { adjustments?: number; behavior?: 'auto' | 'smooth' },
    instance: Virtualizer<T, any>,
  ): void;

  export function useVirtualizer<
    TScrollElement extends Element = Element,
    TItemElement extends Element = Element,
  >(
    options: PartialKeys<
      VirtualizerOptions<TScrollElement, TItemElement>,
      'observeElementRect' | 'observeElementOffset' | 'scrollToFn'
    >,
  ): Virtualizer<TScrollElement, TItemElement>;
}
