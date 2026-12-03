import { useQuery } from '@tanstack/react-query';
import { LOCALE } from '@testtix/shared';
import type { ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router';

import type { CatalogueEvent } from '../api/catalogue.js';
import { ApiError } from '../api/errors.js';
import { AvailabilityBadge, type EventLinkState } from '../catalogue/EventCard.js';
import {
  CATEGORY_LABELS,
  formatEventDateTime,
  formatEventTimeRange,
  formatPriceRange,
  formatStartsIn,
  NOT_ON_SALE_NOTES,
  SEATING_LABELS,
  SECTION_TYPE_LABELS,
  ticketCount,
} from '../catalogue/format.js';
import { useEventClock } from '../catalogue/event-clock.js';
import { catalogueQueries } from '../catalogue/queries.js';
import { errorMessage } from '../forms/form-errors.js';
import { PageTitle } from '../layout/PageTitle.js';
import { queuePath } from '../waiting-room/admission.js';
import { SalesCountdown } from '../waiting-room/SalesCountdown.js';
import { buttonClass, EYEBROW_CLASS, TEXT_LINK_CLASS } from '../ui/styles.js';

/** One published event: when and where, prices, ticket availability per section. */
export function EventDetailPage() {
  const { slug = '' } = useParams();
  const event = useQuery(catalogueQueries.event(slug));

  if (event.isPending) {
    return (
      <>
        <PageTitle title="Loading event" />
        <BackLink />
        <p role="status" className="mt-6 text-neutral-600">
          Loading event…
        </p>
        <DetailSkeleton />
      </>
    );
  }
  if (event.isError) {
    if (event.error instanceof ApiError && event.error.status === 404) {
      return (
        <>
          <PageTitle title="Event not found" />
          <h1 className="text-3xl font-bold tracking-tight">Event not found</h1>
          <p className="mt-4 text-neutral-600">
            There’s no event at this address. It may have been unpublished or cancelled.
          </p>
          <Link to="/events" className={`mt-6 inline-block ${TEXT_LINK_CLASS}`}>
            Browse all events
          </Link>
        </>
      );
    }
    return (
      <>
        <PageTitle title="Event unavailable" />
        <BackLink />
        <h1 className="mt-6 text-3xl font-bold tracking-tight">We couldn’t load this event</h1>
        <div role="alert" className="mt-4 flex flex-col items-start gap-3 text-neutral-700">
          <p>{errorMessage(event.error)}</p>
          <button type="button" onClick={() => void event.refetch()} className={TEXT_LINK_CLASS}>
            Try again
          </button>
        </div>
      </>
    );
  }

  return <EventDetails event={event.data} onSalesOpen={() => void event.refetch()} />;
}

interface EventDetailsProps {
  event: CatalogueEvent;
  /** Called when a ticket drop's sales open by the browser clock. */
  onSalesOpen: () => void;
}

function EventDetails({ event, onSalesOpen }: EventDetailsProps) {
  const { timezone } = event.venue;
  const now = useEventClock(event.startsAt, event.endsAt);
  // The opening date only matters while it is ahead: by the server (the availability) and by the
  // browser clock, which ends a drop's countdown and refetches the event.
  const salesOpenAhead =
    event.availability === 'SALES_NOT_OPEN' && Date.parse(event.salesOpenAt) > now;

  return (
    <>
      <PageTitle title={event.title} />
      <BackLink />
      <article aria-labelledby="event-title" className="mt-6">
        <p className={EYEBROW_CLASS}>
          {CATEGORY_LABELS[event.category]} · {SEATING_LABELS[event.seating]}
        </p>
        <h1 id="event-title" className="mt-1 text-3xl font-bold tracking-tight">
          {event.title}
        </h1>
        <p className="mt-2 text-lg text-neutral-700">{event.performer}</p>

        <div className="mt-8 grid gap-8 md:grid-cols-[1fr_20rem]">
          <dl className="grid grid-cols-[auto_1fr] content-start gap-x-6 gap-y-3">
            <Detail term="When">
              <time dateTime={event.startsAt}>
                {formatEventTimeRange(event.startsAt, event.endsAt, timezone)}
              </time>
              <span className="mt-1 block font-mono text-sm text-neutral-600">
                {formatStartsIn(
                  { startsAt: event.startsAt, endsAt: event.endsAt, timeZone: timezone },
                  now,
                )}
              </span>
            </Detail>
            <Detail term="Where">
              {event.venue.name}
              <br />
              {event.venue.address}, {event.venue.city}
            </Detail>
            <Detail term="Prices">{formatPriceRange(event.priceRange)}</Detail>
            {salesOpenAhead && (
              <Detail term="Sales open">
                <time dateTime={event.salesOpenAt}>
                  {formatEventDateTime(event.salesOpenAt, timezone)}
                </time>
              </Detail>
            )}
            <Detail term="Per order">Up to {ticketCount(event.maxTicketsPerOrder)}</Detail>
          </dl>
          <TicketsCallToAction event={event} onSalesOpen={onSalesOpen} />
        </div>

        <section aria-labelledby="about-heading" className="mt-10">
          <h2 id="about-heading" className="text-xl font-semibold">
            About this event
          </h2>
          <p className="mt-3 max-w-3xl whitespace-pre-line text-neutral-700">{event.description}</p>
        </section>

        <AvailabilityTable event={event} />
      </article>
    </>
  );
}

function Detail({ term, children }: { term: string; children: ReactNode }) {
  return (
    <>
      <dt className="font-medium text-neutral-600">{term}</dt>
      <dd className="text-neutral-900">{children}</dd>
    </>
  );
}

/** The earliest scheduled release across sections, if any. */
function nextRelease(event: CatalogueEvent): string | undefined {
  const dates = event.sections.flatMap((section) =>
    section.nextReleaseAt === null ? [] : [section.nextReleaseAt],
  );
  return dates.sort()[0];
}

const PRIMARY_LINK_CLASS = `mt-1 ${buttonClass('primary', 'lg')}`;

/**
 * The sales state, and the way to buy while the event is on sale. A ticket drop's way in is its
 * waiting room, which opens before sales do; until then a countdown shows when they open.
 */
function TicketsCallToAction({ event, onSalesOpen }: EventDetailsProps) {
  const release = nextRelease(event);
  const releaseNote = release !== undefined && (
    <p>
      {event.tickets.total === 0 ? 'Tickets are' : 'More tickets are'} released{' '}
      <time dateTime={release}>{formatEventDateTime(release, event.venue.timezone)}</time>.
    </p>
  );

  const drop = event.waitingRoomEnabled;
  const dropNote = drop && (
    <p>
      This is a ticket drop: you wait in a queue, and when it’s your turn you get a few minutes to
      choose tickets.
    </p>
  );

  const content = (() => {
    switch (event.availability) {
      case 'ON_SALE':
        if (drop) {
          return (
            <>
              <p>{ticketCount(event.availableTickets)} available.</p>
              {dropNote}
              <Link to={queuePath(event.slug)} className={PRIMARY_LINK_CLASS}>
                Join the queue
              </Link>
            </>
          );
        }
        return (
          <>
            <p>{ticketCount(event.availableTickets)} available.</p>
            <Link to={`/events/${event.slug}/seats`} className={PRIMARY_LINK_CLASS}>
              {event.seating === 'GA' ? 'Choose tickets' : 'Choose seats'}
            </Link>
          </>
        );
      case 'SOLD_OUT':
        return (
          <>
            <p>{NOT_ON_SALE_NOTES.SOLD_OUT}</p>
            {releaseNote}
          </>
        );
      case 'SALES_NOT_OPEN':
        return (
          <>
            <p>{NOT_ON_SALE_NOTES.SALES_NOT_OPEN}</p>
            {releaseNote}
            {drop && (
              <>
                {dropNote}
                <SalesCountdown salesOpenAt={event.salesOpenAt} onOpen={onSalesOpen} />
                <p>
                  Join the waiting room now: everyone who joins before sales open gets a place in a
                  random order.
                </p>
                <Link to={queuePath(event.slug)} className={PRIMARY_LINK_CLASS}>
                  Join the waiting room
                </Link>
              </>
            )}
          </>
        );
      case 'SALES_ENDED':
        return <p>{NOT_ON_SALE_NOTES.SALES_ENDED}</p>;
    }
  })();

  return (
    <section
      aria-labelledby="tickets-heading"
      className="flex flex-col items-stretch gap-3 self-start border border-neutral-200 bg-neutral-50 p-5 text-neutral-700"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="tickets-heading" className="text-lg font-semibold text-neutral-900">
          Tickets
        </h2>
        <AvailabilityBadge availability={event.availability} />
      </div>
      {content}
    </section>
  );
}

const number = (value: number) => value.toLocaleString(LOCALE);
const CELL = 'px-3 py-2 text-left';
const NUMBER_CELL = 'px-3 py-2 text-right tabular-nums';

/** Released tickets per section: available, held and sold, with prices and the next release. */
function AvailabilityTable({ event }: { event: CatalogueEvent }) {
  return (
    <section aria-labelledby="availability-heading" className="mt-10">
      <h2 id="availability-heading" className="text-xl font-semibold">
        Ticket availability
      </h2>
      <p className="mt-1 text-sm text-neutral-600">
        Released tickets only. Times are the venue’s local time.
      </p>
      <div className="mt-3 overflow-x-auto">
        <table
          aria-labelledby="availability-heading"
          className="w-full min-w-[40rem] border-collapse"
        >
          <thead className="border-b border-neutral-300 text-sm text-neutral-600">
            <tr>
              <th scope="col" className={CELL}>
                Section
              </th>
              <th scope="col" className={CELL}>
                Type
              </th>
              <th scope="col" className={CELL}>
                Price
              </th>
              <th scope="col" className={NUMBER_CELL}>
                Available
              </th>
              <th scope="col" className={NUMBER_CELL}>
                Held
              </th>
              <th scope="col" className={NUMBER_CELL}>
                Sold
              </th>
              <th scope="col" className={CELL}>
                Next release
              </th>
            </tr>
          </thead>
          <tbody>
            {event.sections.map((section) => (
              <tr key={section.id} className="border-b border-neutral-200">
                <th scope="row" className={`${CELL} font-medium`}>
                  {section.name}
                </th>
                <td className={CELL}>{SECTION_TYPE_LABELS[section.type]}</td>
                <td className={CELL}>{formatPriceRange(section.priceRange)}</td>
                <td className={NUMBER_CELL}>{number(section.tickets.available)}</td>
                <td className={NUMBER_CELL}>{number(section.tickets.held)}</td>
                <td className={NUMBER_CELL}>{number(section.tickets.sold)}</td>
                <td className={CELL}>
                  {section.nextReleaseAt === null ? (
                    'None'
                  ) : (
                    <time dateTime={section.nextReleaseAt}>
                      {formatEventDateTime(section.nextReleaseAt, event.venue.timezone)}
                    </time>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="font-semibold">
            <tr>
              <th scope="row" className={CELL}>
                All sections
              </th>
              <td className={CELL}>{SEATING_LABELS[event.seating]}</td>
              <td className={CELL}>{formatPriceRange(event.priceRange)}</td>
              <td className={NUMBER_CELL}>{number(event.tickets.available)}</td>
              <td className={NUMBER_CELL}>{number(event.tickets.held)}</td>
              <td className={NUMBER_CELL}>{number(event.tickets.sold)}</td>
              <td className={CELL} />
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

/** Back to the list, with the search and filters the visitor came from. */
function BackLink() {
  const { state } = useLocation() as { state: Partial<EventLinkState> | null };
  const listSearch = typeof state?.listSearch === 'string' ? state.listSearch : '';
  return (
    <Link to={`/events${listSearch.startsWith('?') ? listSearch : ''}`} className={TEXT_LINK_CLASS}>
      ‹ Back to events
    </Link>
  );
}

/** Grey blocks in the shape of the page while it loads. */
function DetailSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="mt-4 flex animate-pulse flex-col gap-4 motion-reduce:animate-none"
    >
      <div className="h-4 w-40 bg-neutral-200" />
      <div className="h-9 w-2/3 bg-neutral-200" />
      <div className="h-5 w-1/3 bg-neutral-200" />
      <div className="mt-6 h-32 w-full bg-neutral-200" />
      <div className="h-48 w-full bg-neutral-200" />
    </div>
  );
}
