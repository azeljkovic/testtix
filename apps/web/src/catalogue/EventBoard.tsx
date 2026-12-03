import { Link } from 'react-router';

import type { CatalogueEventSummary } from '../api/catalogue.js';
import { buttonClass, EYEBROW_CLASS } from '../ui/styles.js';
import type { EventLinkState } from './EventCard.js';
import { useEventClock } from './event-clock.js';
import {
  CATEGORY_LABELS,
  formatEventDay,
  formatEventTime,
  formatStartsIn,
  formatTicketPrice,
  SEATING_LABELS,
} from './format.js';

const DAY_MS = 86_400_000;

const HEAD_CELL = 'px-4 py-3 text-left font-medium';
const CELL = 'px-4 py-4 align-top';

/**
 * Events as a departure board: one row per event with its start (venue time and how soon), title,
 * venue, cheapest price and the way to its tickets. `labelledBy` names the table (a heading).
 */
export function EventBoard({
  events,
  labelledBy,
}: {
  events: CatalogueEventSummary[];
  labelledBy: string;
}) {
  return (
    // Below about 45rem the table scrolls sideways in its box, like the orders table. `relative`
    // keeps the visually hidden text inside the box, or it would widen the page.
    <div className="relative overflow-x-auto border border-neutral-900 bg-white">
      <table aria-labelledby={labelledBy} className="w-full min-w-[44rem] border-collapse">
        <thead className="bg-neutral-900 font-mono text-xs tracking-wider text-white uppercase">
          <tr>
            <th scope="col" className={HEAD_CELL}>
              When
            </th>
            <th scope="col" className={HEAD_CELL}>
              Event
            </th>
            <th scope="col" className={HEAD_CELL}>
              Venue
            </th>
            <th scope="col" className={`${HEAD_CELL} text-right`}>
              From
            </th>
            <th scope="col" className={HEAD_CELL}>
              <span className="sr-only">Tickets</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {events.map((event) => (
            <EventRow key={event.id} event={event} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EventRow({ event }: { event: CatalogueEventSummary }) {
  const timeZone = event.venue.timezone;
  const now = useEventClock(event.startsAt, event.endsAt);
  const soon = Date.parse(event.startsAt) - now < DAY_MS;
  const action = event.seating === 'GA' ? 'Choose tickets' : 'Choose seats';

  return (
    <tr className="border-t border-neutral-900 first:border-t-0">
      <td className={`${CELL} font-mono whitespace-nowrap`}>
        <time dateTime={event.startsAt} className="block">
          <span className="block text-xl font-semibold tabular-nums">
            {formatEventTime(event.startsAt, timeZone)}
          </span>
          <span className="block text-sm text-neutral-600">
            {formatEventDay(event.startsAt, timeZone)}
          </span>
        </time>
        <span
          className={`mt-1.5 inline-block px-1.5 py-0.5 text-xs font-semibold uppercase ${
            soon ? 'bg-yellow-400 text-neutral-900' : 'bg-neutral-200 text-neutral-800'
          }`}
        >
          {formatStartsIn({ ...event, timeZone }, now)}
        </span>
      </td>
      <th scope="row" className={`${CELL} text-left font-normal`}>
        <span className={`block text-xs ${EYEBROW_CLASS}`}>
          {CATEGORY_LABELS[event.category]} · {SEATING_LABELS[event.seating]}
        </span>
        <Link
          to={`/events/${event.slug}`}
          state={{ listSearch: '' } satisfies EventLinkState}
          className="mt-0.5 block text-lg leading-snug font-semibold text-neutral-900 underline-offset-4 hover:underline"
        >
          {event.title}
        </Link>
        <span className="block text-neutral-700">{event.performer}</span>
      </th>
      <td className={`${CELL} text-neutral-700`}>
        <span className="block">{event.venue.name}</span>
        <span className="block text-sm text-neutral-600">{event.venue.city}</span>
      </td>
      <td className={`${CELL} text-right font-mono text-lg font-semibold whitespace-nowrap`}>
        {formatTicketPrice(event.priceRange.minCents)}
      </td>
      <td className={`${CELL} text-right`}>
        {/* A ticket drop's seat page sends you to its waiting room first. */}
        <Link
          to={`/events/${event.slug}/seats`}
          className={`whitespace-nowrap ${buttonClass('secondary', 'sm')}`}
        >
          {action}
          <span className="sr-only">: {event.title}</span>
        </Link>
      </td>
    </tr>
  );
}
