import { type RefObject, useEffect, useState } from 'react';

/** Whether a box scrolls sideways, and whether it is scrolled to either end. */
export interface HorizontalOverflow {
  overflows: boolean;
  atStart: boolean;
  atEnd: boolean;
}

const NO_OVERFLOW: HorizontalOverflow = { overflows: false, atStart: true, atEnd: true };

/** Measures `element` (a pixel of slack, so subpixel widths don't count as overflow). */
export function measureOverflow(element: HTMLElement): HorizontalOverflow {
  const max = element.scrollWidth - element.clientWidth;
  if (max <= 1) return NO_OVERFLOW;
  return {
    overflows: true,
    atStart: element.scrollLeft <= 1,
    atEnd: element.scrollLeft >= max - 1,
  };
}

/**
 * Follows the horizontal overflow of the scroll box in `ref`: measured on mount, on scroll and
 * whenever the box or its first child (the content) changes size.
 */
export function useHorizontalOverflow(ref: RefObject<HTMLElement | null>): HorizontalOverflow {
  const [overflow, setOverflow] = useState(NO_OVERFLOW);
  useEffect(() => {
    const element = ref.current;
    if (element === null) return;
    const update = () => {
      const next = measureOverflow(element);
      setOverflow((previous) =>
        previous.overflows === next.overflows &&
        previous.atStart === next.atStart &&
        previous.atEnd === next.atEnd
          ? previous
          : next,
      );
    };
    update();
    element.addEventListener('scroll', update, { passive: true });
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(update);
    observer?.observe(element);
    if (element.firstElementChild !== null) observer?.observe(element.firstElementChild);
    return () => {
      element.removeEventListener('scroll', update);
      observer?.disconnect();
    };
  }, [ref]);
  return overflow;
}
