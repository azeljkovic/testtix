import {
  type EventAvailability,
  type EventCategory,
  type EventSeating,
  formatPrice,
  LOCALE,
  type SectionType,
} from '@testtix/shared';

export const CATEGORY_LABELS: Record<EventCategory, string> = {
  CONCERT: 'Concert',
  TALK: 'Talk',
  MEETUP: 'Meetup',
};

export const SEATING_LABELS: Record<EventSeating, string> = {
  SEATED: 'Reserved seating',
  GA: 'General admission',
  MIXED: 'Seated and standing',
};

export const AVAILABILITY_LABELS: Record<EventAvailability, string> = {
  ON_SALE: 'On sale',
  SOLD_OUT: 'Sold out',
  SALES_NOT_OPEN: 'Not on sale yet',
  SALES_ENDED: 'Sales ended',
};

/** Why tickets can't be chosen, for each availability but `ON_SALE`. */
export const NOT_ON_SALE_NOTES: Record<Exclude<EventAvailability, 'ON_SALE'>, string> = {
  SOLD_OUT:
    'Every released ticket is sold or held. Held tickets go back on sale if their hold expires.',
  SALES_NOT_OPEN: 'Tickets aren’t on sale yet.',
  SALES_ENDED: 'This event has started, so tickets are no longer sold.',
};

export const SECTION_TYPE_LABELS: Record<SectionType, string> = {
  SEATED: 'Seated',
  GA: 'General admission',
};

const DATE_TIME_OPTIONS: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
};

/**
 * An event time in the venue's time zone, e.g. "Sat, Dec 5, 2026, 8:00 PM EST": a visitor sees the
 * time printed on the ticket, wherever they are.
 */
export function formatEventDateTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, { ...DATE_TIME_OPTIONS, timeZone }).format(new Date(iso));
}

/** An event's start time in the venue's time zone, e.g. "8:00 PM EST". */
export function formatEventTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
    timeZone,
  }).format(new Date(iso));
}

/** An event's day in the venue's time zone, e.g. "Sat, Dec 5, 2026". */
export function formatEventDay(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone,
  }).format(new Date(iso));
}

/** An event's start and end in the venue's time zone, e.g. "Sat, Dec 5, 2026, 8:00 – 11:00 PM EST". */
export function formatEventTimeRange(startIso: string, endIso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, { ...DATE_TIME_OPTIONS, timeZone }).formatRange(
    new Date(startIso),
    new Date(endIso),
  );
}

/** A ticket price; 0 is "Free". */
export function formatTicketPrice(cents: number): string {
  return cents === 0 ? 'Free' : formatPrice(cents);
}

/** A price range, e.g. "$25.00 – $40.00", or a single price when every ticket costs the same. */
export function formatPriceRange({ minCents, maxCents }: { minCents: number; maxCents: number }) {
  return minCents === maxCents
    ? formatTicketPrice(minCents)
    : `${formatTicketPrice(minCents)} – ${formatTicketPrice(maxCents)}`;
}

/** "1 ticket", "3 tickets". */
export function ticketCount(count: number): string {
  return `${count.toLocaleString(LOCALE)} ${count === 1 ? 'ticket' : 'tickets'}`;
}

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

/** The calendar date of an instant in a time zone, as a day number (days since 1970-01-01). */
function zonedDay(ms: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(ms);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((candidate) => candidate.type === type)?.value);
  return Date.UTC(part('year'), part('month') - 1, part('day')) / DAY_MS;
}

/**
 * How soon an event starts, at `nowMs`: "Starts in 25 minutes" (rounded up) and "Starts in 3 hours"
 * (rounded down) in its last 24 hours; before that by calendar days in the venue's time zone,
 * "Starts tomorrow" or "Starts in 9 days". Then "Happening now" until it ends, and "Ended".
 */
export function formatStartsIn(
  { startsAt, endsAt, timeZone }: { startsAt: string; endsAt: string; timeZone: string },
  nowMs: number,
): string {
  const start = Date.parse(startsAt);
  if (nowMs >= Date.parse(endsAt)) return 'Ended';
  if (nowMs >= start) return 'Happening now';
  const relative = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });
  const minutes = Math.ceil((start - nowMs) / MINUTE_MS);
  if (minutes < 60) return `Starts ${relative.format(minutes, 'minute')}`;
  if (minutes < 24 * 60) return `Starts ${relative.format(Math.floor(minutes / 60), 'hour')}`;
  return `Starts ${relative.format(zonedDay(start, timeZone) - zonedDay(nowMs, timeZone), 'day')}`;
}
