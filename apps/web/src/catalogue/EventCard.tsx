import type { EventAvailability } from '@testtix/shared';
import { Link } from 'react-router';

import type { CatalogueEventSummary } from '../api/catalogue.js';
import {
  AVAILABILITY_LABELS,
  CATEGORY_LABELS,
  formatEventDateTime,
  formatPriceRange,
  SEATING_LABELS,
} from './format.js';
import { CARD_CLASS, EYEBROW_CLASS } from '../ui/styles.js';
import { Badge, type BadgeTone } from '../ui/Badge.js';

/** Router state of a link into an event page: the list query to go back to. */
export interface EventLinkState {
  listSearch: string;
}

const AVAILABILITY_TONES: Record<EventAvailability, BadgeTone> = {
  ON_SALE: 'success',
  SOLD_OUT: 'danger',
  SALES_NOT_OPEN: 'warning',
  SALES_ENDED: 'neutral',
};

/** The sales state as text (never colour alone). */
export function AvailabilityBadge({ availability }: { availability: EventAvailability }) {
  return <Badge tone={AVAILABILITY_TONES[availability]}>{AVAILABILITY_LABELS[availability]}</Badge>;
}

/** One event in the list. The title links to the event page; the whole card is clickable. */
export function EventCard({
  event,
  listSearch,
}: {
  event: CatalogueEventSummary;
  listSearch: string;
}) {
  const titleId = `event-${event.id}-title`;
  return (
    <article
      aria-labelledby={titleId}
      className={`relative flex h-full flex-col gap-2 p-5 hover:bg-yellow-50 ${CARD_CLASS}`}
    >
      <p className={EYEBROW_CLASS}>
        {CATEGORY_LABELS[event.category]} · {SEATING_LABELS[event.seating]}
      </p>
      <h3 id={titleId} className="text-xl font-semibold text-neutral-900">
        <Link
          to={`/events/${event.slug}`}
          state={{ listSearch } satisfies EventLinkState}
          // The link's ::after covers the card, so a click anywhere opens the event.
          className="after:absolute after:inset-0 after:content-['']"
        >
          {event.title}
        </Link>
      </h3>
      <p className="text-neutral-700">{event.performer}</p>
      <p className="text-neutral-700">
        <time dateTime={event.startsAt}>
          {formatEventDateTime(event.startsAt, event.venue.timezone)}
        </time>
      </p>
      <p className="text-neutral-700">
        {event.venue.name}, {event.venue.city}
      </p>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
        <p className="font-semibold text-neutral-900">{formatPriceRange(event.priceRange)}</p>
        <AvailabilityBadge availability={event.availability} />
      </div>
    </article>
  );
}
