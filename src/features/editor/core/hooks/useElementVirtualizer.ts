'use client';

import { useEffect, useLayoutEffect, useReducer, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  Virtualizer,
  elementScroll,
  observeElementOffset,
  observeElementRect,
  type PartialKeys,
  type ScrollToOptions,
  type VirtualItem,
  type VirtualizerOptions,
} from '@tanstack/react-virtual';

const useIsomorphicLayoutEffect =
  typeof document !== 'undefined' ? useLayoutEffect : useEffect;

export type ElementVirtualizerOptions<
  TScrollElement extends Element,
  TItemElement extends Element = Element,
> = PartialKeys<
  VirtualizerOptions<TScrollElement, TItemElement>,
  'observeElementRect' | 'observeElementOffset' | 'scrollToFn'
>;

export interface ElementVirtualizerSnapshot<TItemElement extends Element = Element> {
  readonly version: number;
  getVirtualItems: () => VirtualItem[];
  getTotalSize: () => number;
  scrollToIndex: (index: number, options?: ScrollToOptions) => void;
  measureElement: (node: TItemElement | null | undefined) => void;
}

function createManagedVirtualizer<
  TScrollElement extends Element,
  TItemElement extends Element,
>(
  initialOptions: ElementVirtualizerOptions<TScrollElement, TItemElement>,
  rerender: () => void,
) {
  let measuring = false;
  const instance = new Virtualizer<TScrollElement, TItemElement>({
    observeElementRect,
    observeElementOffset,
    scrollToFn: elementScroll,
    ...initialOptions,
    onChange: (inst, sync) => {
      if (sync && !measuring) {
        flushSync(rerender);
      } else {
        rerender();
      }
      initialOptions.onChange?.(inst, sync);
    },
  });
  const rawMeasure = instance.measureElement;
  instance.measureElement = (node) => {
    measuring = true;
    try {
      rawMeasure(node);
    } finally {
      measuring = false;
    }
  };
  const mount = () => {
    const didMountKey = '_didMount' as const;
    return instance[didMountKey]();
  };
  const syncOptions = (
    nextOptions: ElementVirtualizerOptions<TScrollElement, TItemElement>,
  ) => {
    instance.setOptions({
      observeElementRect,
      observeElementOffset,
      scrollToFn: elementScroll,
      ...nextOptions,
      onChange: (inst, sync) => {
        if (sync && !measuring) {
          flushSync(rerender);
        } else {
          rerender();
        }
        nextOptions.onChange?.(inst, sync);
      },
    });
    const willUpdateKey = '_willUpdate' as const;
    return instance[willUpdateKey]();
  };
  return { instance, mount, syncOptions };
}

/**
 * React-Compiler-safe wrapper around `@tanstack/virtual-core`'s `Virtualizer`.
 * Returns a fresh snapshot object on every range/measurement update so
 * compiler-memoized child expressions never observe stale virtual items.
 */
export function useElementVirtualizer<
  TScrollElement extends Element,
  TItemElement extends Element = Element,
>(
  options: ElementVirtualizerOptions<TScrollElement, TItemElement>,
): ElementVirtualizerSnapshot<TItemElement> {
  const [version, rerender] = useReducer((x: number) => x + 1, 0);
  const [managed] = useState(() => createManagedVirtualizer(options, rerender));

  useIsomorphicLayoutEffect(() => {
    return managed.mount();
  }, [managed]);

  useIsomorphicLayoutEffect(() => {
    return managed.syncOptions(options);
  });

  return {
    version,
    getVirtualItems: () => managed.instance.getVirtualItems(),
    getTotalSize: () => managed.instance.getTotalSize(),
    scrollToIndex: (index, alignOpts) => managed.instance.scrollToIndex(index, alignOpts),
    measureElement: managed.instance.measureElement,
  };
}
