import { useQuery } from '@tanstack/react-query';
import { LOCALE } from '@testtix/shared';
import { Link, useSearchParams } from 'react-router';

import { LINK_CLASS, PRIMARY_BUTTON_CLASS, soldPercent } from '../../admin/format.js';
import { adminQueries } from '../../admin/queries.js';
import type { AdminEventSummary } from '../../api/admin.js';
import { useEventClock } from '../../catalogue/event-clock.js';
import { formatEventDay, formatEventTime, formatStartsIn } from '../../catalogue/format.js';
import { Pagination } from '../../catalogue/Pagination.js';
import { errorMessage } from '../../forms/form-errors.js';
import { PageTitle } from '../../layout/PageTitle.js';

/** How often the counts are fetched again while the page is open (held tickets change quickly). */
const OVERVIEW_REFRESH_MS = 15_000;

const DAY_MS = 86_400_000;

const HEAD_CELL = 'px-4 py-3 text-left font-medium';
const NUMBER_HEAD_CELL = `${HEAD_CELL} text-right`;
const CELL = 'px-4 py-3 align-top';
const NUMBER_CELL = `${CELL} text-right font-mono text-lg tabular-nums`;

/** `?page=2`; anything else is page 1. */
function parsePage(searchParams: URLSearchParams): number {
  const page = Number(searchParams.get('page'));
  return Number.isInteger(page) && page > 1 ? page : 1;
}

function hrefFor(page: number): string {
  return page > 1 ? `/admin?page=${String(page)}` : '/admin';
}

/**
 * The admin landing page: every published event that hasn't ended (server clock), soonest first,
 * with its tickets available, held and sold. Drafts and cancelled events are on the event list.
 */
export function AdminDashboardPage() {
  const [searchParams] = useSearchParams();
  const page = parsePage(searchParams);
  const events = useQuery({
    ...adminQueries.events({ status: 'PUBLISHED', when: 'upcoming', page }),
    refetchInterval: OVERVIEW_REFRESH_MS,
  });

  return (
    <>
      <PageTitle title="Admin: overview" />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Overview</h1>
        <Link to="/admin/events/new" className={PRIMARY_BUTTON_CLASS}>
          New event
        </Link>
      </div>

      <section aria-labelledby="upcoming-events-heading" className="mt-8">
        <h2 id="upcoming-events-heading" className="text-xl font-semibold">
          Upcoming events
        </h2>
        <p className="mt-1 text-neutral-700">
          Published events that haven’t ended, soonest first. Ticket counts update every{' '}
          {String(OVERVIEW_REFRESH_MS / 1000)} seconds. Drafts and cancelled events are in{' '}
          <Link to="/admin/events" className={LINK_CLASS}>
            all events
          </Link>
          .
        </p>
        <div className="mt-4">
          {events.data === undefined ? (
            events.isError ? (
              <LoadError error={events.error} onRetry={() => void events.refetch()} />
            ) : (
              <p role="status" className="text-neutral-600">
                Loading events…
              </p>
            )
          ) : (
            <>
              {/* A failed refresh keeps the last counts on screen. */}
              {events.isError && (
                <LoadError error={events.error} onRetry={() => void events.refetch()} stale />
              )}
              {events.data.items.length === 0 ? (
                <p className="text-neutral-700">
                  {events.data.total > 0
                    ? 'There’s nothing on this page.'
                    : 'No published events are coming up.'}
                </p>
              ) : (
                <>
                  <OverviewTable events={events.data.items} />
                  <Pagination page={page} totalPages={events.data.totalPages} hrefFor={hrefFor} />
                </>
              )}
            </>
          )}
        </div>
      </section>
    </>
  );
}

function LoadError({
  error,
  onRetry,
  stale = false,
}: {
  error: Error;
  onRetry: () => void;
  stale?: boolean;
}) {
  return (
    <div role="alert" className="mb-4 flex flex-col items-start gap-2 text-red-900">
      <p className="font-medium">
        {stale
          ? 'We couldn’t update the ticket counts; these may be out of date.'
          : 'We couldn’t load the events.'}{' '}
        {errorMessage(error)}
      </p>
      <button type="button" onClick={onRetry} className={LINK_CLASS}>
        Try again
      </button>
    </div>
  );
}

function OverviewTable({ events }: { events: AdminEventSummary[] }) {
  return (
    // Scrolls sideways in its box on narrow screens; `relative` keeps the visually hidden caption
    // inside the box.
    <div className="relative overflow-x-auto border border-neutral-900 bg-white">
      <table className="w-full min-w-[44rem] border-collapse">
        <caption className="sr-only">Upcoming published events, soonest first</caption>
        <thead className="on-dark font-mono text-xs tracking-wider uppercase">
          <tr>
            <th scope="col" className={HEAD_CELL}>
              Starts
            </th>
            <th scope="col" className={HEAD_CELL}>
              Event
            </th>
            <th scope="col" className={NUMBER_HEAD_CELL}>
              Tickets
            </th>
            <th scope="col" className={NUMBER_HEAD_CELL}>
              Available
            </th>
            <th scope="col" className={NUMBER_HEAD_CELL}>
              Held
            </th>
            <th scope="col" className={NUMBER_HEAD_CELL}>
              Sold
            </th>
          </tr>
        </thead>
        <tbody>
          {events.map((event) => (
            <OverviewRow key={event.id} event={event} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OverviewRow({ event }: { event: AdminEventSummary }) {
  const timeZone = event.venue.timezone;
  const now = useEventClock(event.startsAt, event.endsAt);
  const soon = Date.parse(event.startsAt) - now < DAY_MS;
  const { tickets } = event;
  const percent = soldPercent(tickets);
  const count = (n: number) => n.toLocaleString(LOCALE);

  return (
    <tr className="border-t border-neutral-900 first:border-t-0">
      <td className={`${CELL} font-mono whitespace-nowrap`}>
        <time dateTime={event.startsAt} className="block">
          <span className="block font-semibold tabular-nums">
            {formatEventTime(event.startsAt, timeZone)}
          </span>
          <span className="block text-sm text-neutral-600">
            {formatEventDay(event.startsAt, timeZone)}
          </span>
        </time>
        <span
          className={`mt-1.5 inline-block px-1.5 py-0.5 text-xs font-semibold uppercase ${
            soon ? 'bg-yellow-400 text-neutral-900 scheme-light' : 'bg-neutral-200 text-neutral-800'
          }`}
        >
          {formatStartsIn({ ...event, timeZone }, now)}
        </span>
      </td>
      <th scope="row" className={`${CELL} text-left font-normal`}>
        <Link to={`/admin/events/${event.id}`} className={`${LINK_CLASS} font-semibold`}>
          {event.title}
        </Link>
        <span className="block text-neutral-700">{event.performer}</span>
        <span className="block text-sm text-neutral-600">
          {event.venue.name}, {event.venue.city}
        </span>
      </th>
      <td className={NUMBER_CELL}>{count(tickets.total)}</td>
      <td className={NUMBER_CELL}>{count(tickets.available)}</td>
      <td className={NUMBER_CELL}>
        <span
          className={
            tickets.held > 0 ? 'bg-yellow-400 px-1.5 text-neutral-900 scheme-light' : undefined
          }
        >
          {count(tickets.held)}
        </span>
      </td>
      <td className={NUMBER_CELL}>
        <span className="block">{count(tickets.sold)}</span>
        {percent !== null && (
          <span className="mt-1 flex items-center justify-end gap-2 text-xs text-neutral-600">
            <span aria-hidden="true" className="block h-1.5 w-16 bg-neutral-200">
              <span
                className="block h-full bg-neutral-900"
                style={{ width: `${String((tickets.sold / tickets.total) * 100)}%` }}
              />
            </span>
            {String(percent)}%
          </span>
        )}
      </td>
    </tr>
  );
}
