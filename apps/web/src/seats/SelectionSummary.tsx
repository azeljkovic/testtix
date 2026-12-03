import { formatPrice } from '@testtix/shared';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';

import { formatTicketPrice, ticketCount } from '../catalogue/format.js';
import { type SelectedSeat, type SelectionSummary as Summary, seatPlace } from './selection.js';
import { useStickyBarHeight } from '../ui/sticky-bar.js';
import { TEXT_LINK_CLASS } from '../ui/styles.js';

interface SelectionSummaryProps {
  summary: Summary;
  maxTickets: number;
  onRemoveSeat: (seat: SelectedSeat) => void;
  onRemoveGa: (sectionId: string) => void;
  onClear: () => void;
  /** Moves the focus to the heading when it appears (e.g. after a hold was released). */
  focusOnMount?: boolean;
  /** Actions below the summary (the hold button). */
  children?: ReactNode;
}

const REMOVE_CLASS = `text-sm ${TEXT_LINK_CLASS}`;

/**
 * The picked seats and GA places with their prices, the ticket count and the running total.
 *
 * From `lg` up it is the page's sidebar. Below `lg` it is a bar fixed to the bottom of the screen:
 * the heading, the count and total, the actions (`children`) and a "Selection details" toggle that
 * opens the rest. One element for both layouts, so the hold button exists once.
 */
export function SelectionSummary({
  summary,
  maxTickets,
  onRemoveSeat,
  onRemoveGa,
  onClear,
  focusOnMount = false,
  children,
}: SelectionSummaryProps) {
  const { seats, ga, count, totalCents } = summary;
  // A remove button disappears with its line, so the focus moves to the heading instead of the page.
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shouldFocus = useRef(focusOnMount);
  useEffect(() => {
    if (shouldFocus.current) headingRef.current?.focus();
  }, []);
  const andRefocus = (action: () => void) => () => {
    action();
    headingRef.current?.focus();
  };

  const barRef = useRef<HTMLElement>(null);
  useStickyBarHeight(barRef);
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();

  return (
    <>
      <section
        ref={barRef}
        aria-labelledby="selection-heading"
        className="fixed inset-x-0 bottom-0 z-20 flex flex-col gap-3 border-t-2 border-neutral-900 bg-neutral-50 px-4 py-3 text-neutral-700 lg:static lg:gap-4 lg:border lg:border-neutral-200 lg:p-5"
      >
        <div className="flex items-center gap-3">
          <h2
            ref={headingRef}
            id="selection-heading"
            tabIndex={-1}
            className="grow text-lg font-semibold text-neutral-900 focus:outline-none"
          >
            Your selection
          </h2>
          <p className="font-mono text-sm font-semibold text-neutral-900 tabular-nums lg:hidden">
            {ticketCount(count)} · {formatPrice(totalCents)}
          </p>
          <button
            type="button"
            aria-label="Selection details"
            aria-expanded={expanded}
            aria-controls={detailsId}
            onClick={() => {
              setExpanded(!expanded);
            }}
            className="flex size-10 shrink-0 items-center justify-center border-2 border-neutral-900 bg-white text-neutral-900 hover:bg-yellow-100 lg:hidden"
          >
            <svg
              viewBox="0 0 16 16"
              aria-hidden="true"
              className={`size-4 ${expanded ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 10l5-5 5 5" />
            </svg>
          </button>
        </div>
        <div
          id={detailsId}
          className={`${expanded ? 'flex' : 'hidden'} max-h-[50vh] flex-col gap-4 overflow-y-auto lg:flex lg:max-h-none lg:overflow-visible`}
        >
          {count === 0 ? (
            <p>No tickets chosen yet.</p>
          ) : (
            <ul aria-label="Chosen tickets" className="flex flex-col divide-y divide-neutral-200">
              {seats.map((selected) => {
                const place = seatPlace(
                  selected.section.name,
                  selected.row.label,
                  selected.seat.number,
                );
                return (
                  <li key={selected.seat.id} className="flex flex-wrap items-baseline gap-x-3 py-2">
                    <span className="grow">{place}</span>
                    <span className="tabular-nums">
                      {formatTicketPrice(selected.seat.priceCents ?? 0)}
                    </span>
                    <button
                      type="button"
                      onClick={andRefocus(() => {
                        onRemoveSeat(selected);
                      })}
                      className={REMOVE_CLASS}
                    >
                      Remove <span className="sr-only">{place}</span>
                    </button>
                  </li>
                );
              })}
              {ga.map(({ section, quantity, cents }) => (
                <li key={section.id} className="flex flex-wrap items-baseline gap-x-3 py-2">
                  <span className="grow">
                    {section.name}, {ticketCount(quantity)}
                  </span>
                  <span className="tabular-nums">{formatTicketPrice(cents)}</span>
                  <button
                    type="button"
                    onClick={andRefocus(() => {
                      onRemoveGa(section.id);
                    })}
                    className={REMOVE_CLASS}
                  >
                    Remove <span className="sr-only">{section.name} tickets</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-t border-neutral-300 pt-3">
            <dt>Tickets</dt>
            <dd className="text-right tabular-nums">
              {count.toString()} of {maxTickets.toString()}
            </dd>
            <dt className="font-semibold text-neutral-900">Total</dt>
            <dd className="text-right font-semibold text-neutral-900 tabular-nums">
              {formatPrice(totalCents)}
            </dd>
          </dl>
          {count >= maxTickets ? (
            <p className="text-sm">
              You’ve reached the limit of {ticketCount(maxTickets)} per order.
            </p>
          ) : (
            <p className="text-sm">Up to {ticketCount(maxTickets)} per order.</p>
          )}
          {count > 0 && (
            <button
              type="button"
              onClick={andRefocus(onClear)}
              className={`self-start ${REMOVE_CLASS}`}
            >
              Clear selection
            </button>
          )}
        </div>
        {children}
      </section>
      {/* Below lg: room at the end of the page, so the bar never covers its last lines. */}
      <div aria-hidden="true" className="h-(--sticky-bar-height) lg:hidden" />
    </>
  );
}
