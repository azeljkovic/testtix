import { type RefObject, useEffect } from 'react';

/** The CSS variable `index.css` reads for `scroll-padding-bottom` below `lg`. */
export const STICKY_BAR_HEIGHT_VAR = '--sticky-bar-height';

/**
 * For a bar fixed to the bottom of small screens: keeps `--sticky-bar-height` on `<html>` equal to
 * the bar's height, so the page's `scroll-padding-bottom` (below `lg`, in `index.css`) stops the
 * bar from covering a focused element, and a spacer of that height keeps the page end in reach.
 * Removed again when the bar goes.
 */
export function useStickyBarHeight(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const bar = ref.current;
    if (bar === null) return;
    const root = document.documentElement;
    const update = () => {
      root.style.setProperty(STICKY_BAR_HEIGHT_VAR, `${bar.offsetHeight.toString()}px`);
    };
    update();
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(update);
    observer?.observe(bar);
    return () => {
      observer?.disconnect();
      root.style.removeProperty(STICKY_BAR_HEIGHT_VAR);
    };
  }, [ref]);
}
