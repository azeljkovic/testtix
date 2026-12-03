import { describe, expect, it } from 'vitest';

import {
  formatEventDateTime,
  formatEventDay,
  formatEventTime,
  formatEventTimeRange,
  formatPriceRange,
  formatStartsIn,
  ticketCount,
} from './format.js';

// ICU puts a narrow no-break space (U+202F) before AM/PM; `\s` matches it.
describe('formatEventDateTime', () => {
  it('shows the time in the venue’s time zone, whatever the browser’s', () => {
    expect(formatEventDateTime('2026-12-13T04:30:00.000Z', 'America/New_York')).toMatch(
      /^Sat, Dec 12, 2026, 11:30\sPM EST$/,
    );
    expect(formatEventDateTime('2026-12-13T04:30:00.000Z', 'Europe/Berlin')).toMatch(
      /^Sun, Dec 13, 2026, 5:30\sAM GMT\+1$/,
    );
  });
});

describe('formatEventTime and formatEventDay', () => {
  it('split the start into time and day, in the venue’s time zone', () => {
    expect(formatEventTime('2026-12-13T04:30:00.000Z', 'America/New_York')).toMatch(
      /^11:30\sPM EST$/,
    );
    expect(formatEventDay('2026-12-13T04:30:00.000Z', 'America/New_York')).toBe(
      'Sat, Dec 12, 2026',
    );
    expect(formatEventDay('2026-12-13T04:30:00.000Z', 'Europe/Berlin')).toBe('Sun, Dec 13, 2026');
  });
});

describe('formatEventTimeRange', () => {
  it('shares the date when the event ends the same day', () => {
    expect(
      formatEventTimeRange(
        '2026-12-12T23:00:00.000Z',
        '2026-12-13T01:30:00.000Z',
        'America/New_York',
      ),
    ).toMatch(/^Sat, Dec 12, 2026, 6:00\s–\s8:30\sPM EST$/);
  });
});

describe('formatPriceRange', () => {
  it.each([
    [{ minCents: 2500, maxCents: 2500 }, '$25.00'],
    [{ minCents: 2500, maxCents: 8900 }, '$25.00 – $89.00'],
    [{ minCents: 0, maxCents: 0 }, 'Free'],
    [{ minCents: 0, maxCents: 1000 }, 'Free – $10.00'],
  ])('%o → %s', (range, expected) => {
    expect(formatPriceRange(range)).toBe(expected);
  });
});

describe('ticketCount', () => {
  it.each([
    [1, '1 ticket'],
    [6, '6 tickets'],
    [1250, '1,250 tickets'],
  ])('%i → %s', (count, expected) => {
    expect(ticketCount(count)).toBe(expected);
  });
});

describe('formatStartsIn', () => {
  // Sat, Dec 12, 2026, 11:30 PM – Sun 2:00 AM in New York (EST, UTC−5).
  const event = {
    startsAt: '2026-12-13T04:30:00.000Z',
    endsAt: '2026-12-13T07:00:00.000Z',
    timeZone: 'America/New_York',
  };
  const start = Date.parse(event.startsAt);
  const at = (iso: string) => formatStartsIn(event, Date.parse(iso));

  it('rounds minutes up in the last hour', () => {
    expect(formatStartsIn(event, start - 1000)).toBe('Starts in 1 minute');
    expect(formatStartsIn(event, start - 60_000)).toBe('Starts in 1 minute');
    expect(formatStartsIn(event, start - 60_001)).toBe('Starts in 2 minutes');
    expect(formatStartsIn(event, start - 59 * 60_000)).toBe('Starts in 59 minutes');
    // Rounded up, that is 60 minutes: an hour.
    expect(formatStartsIn(event, start - 59 * 60_000 - 1)).toBe('Starts in 1 hour');
  });

  it('rounds hours down in the last 24 hours', () => {
    expect(formatStartsIn(event, start - 3_600_000)).toBe('Starts in 1 hour');
    expect(formatStartsIn(event, start - 3_600_001)).toBe('Starts in 1 hour');
    expect(formatStartsIn(event, start - 3 * 3_600_000 - 1)).toBe('Starts in 3 hours');
    expect(formatStartsIn(event, start - 24 * 3_600_000 + 60_000)).toBe('Starts in 23 hours');
  });

  it('counts calendar days in the venue’s time zone from 24 hours out', () => {
    // Fri 11:30 PM in New York: 24 hours, one calendar day.
    expect(at('2026-12-12T04:30:00.000Z')).toBe('Starts tomorrow');
    // Fri 12:00 AM: 47.5 hours, still one calendar day.
    expect(at('2026-12-11T05:00:00.000Z')).toBe('Starts tomorrow');
    // Thu 11:00 PM: an hour earlier, two calendar days.
    expect(at('2026-12-11T04:00:00.000Z')).toBe('Starts in 2 days');
    expect(at('2026-12-03T12:00:00.000Z')).toBe('Starts in 9 days');
  });

  it('says the event is on until it ends, then that it ended', () => {
    expect(formatStartsIn(event, start)).toBe('Happening now');
    expect(at('2026-12-13T06:59:59.999Z')).toBe('Happening now');
    expect(at('2026-12-13T07:00:00.000Z')).toBe('Ended');
  });
});
