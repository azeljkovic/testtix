import { useEffect, useState } from 'react';

const MINUTE_MS = 60_000;

/**
 * The browser clock for an event page's start and end labels (`formatStartsIn()`): `Date.now()`,
 * read again on each whole minute before `startsAt` (then before `endsAt`) and never after the
 * end. Like `useCountdown()`, one `setTimeout` at a time, so faked clocks move it.
 */
export function useEventClock(startsAt: string, endsAt: string): number {
  const start = Date.parse(startsAt);
  const end = Date.parse(endsAt);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    // From the clock as it is now, not the render's `now`: the render may have come late.
    const current = Date.now();
    if (current >= end) return;
    const msLeft = (current < start ? start : end) - current;
    const timer = setTimeout(
      () => {
        setNow(Date.now());
      },
      msLeft % MINUTE_MS || MINUTE_MS,
    );
    return () => {
      clearTimeout(timer);
    };
  }, [start, end, now]);

  return now;
}
