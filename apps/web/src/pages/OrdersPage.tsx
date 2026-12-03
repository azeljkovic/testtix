import { useQuery } from '@tanstack/react-query';
import { formatPrice, type OrderStatus, type OrderTimeframe } from '@testtix/shared';
import { Link, useSearchParams } from 'react-router';

import type { OrderSummary } from '../api/orders.js';
import { formatEventDateTime } from '../catalogue/format.js';
import { Pagination } from '../catalogue/Pagination.js';
import { errorMessage } from '../forms/form-errors.js';
import { PageTitle } from '../layout/PageTitle.js';
import { formatOrderedAt, ORDER_STATUS_LABELS } from '../orders/format.js';
import { orderQueries } from '../orders/queries.js';
import { TEXT_LINK_CLASS } from '../ui/styles.js';
import { Badge, type BadgeTone } from '../ui/Badge.js';

const CELL = 'px-3 py-3 text-left align-top';

const BADGE_TONES: Record<OrderStatus, BadgeTone> = {
  PENDING_PAYMENT: 'info',
  PROCESSING: 'info',
  CONFIRMED: 'success',
  FAILED: 'danger',
  EXPIRED: 'neutral',
};

/** `?page=2`; anything else is page 1. */
function pageParam(searchParams: URLSearchParams): number {
  const page = Number(searchParams.get('page'));
  return Number.isInteger(page) && page > 1 ? page : 1;
}

/** `?when=past`; anything else is the upcoming list. */
function whenParam(searchParams: URLSearchParams): OrderTimeframe {
  return searchParams.get('when') === 'past' ? 'past' : 'upcoming';
}

/** The list's address: the upcoming list is plain `/orders`. */
function ordersPath(when: OrderTimeframe, page = 1): string {
  const query = new URLSearchParams();
  if (when === 'past') query.set('when', 'past');
  if (page > 1) query.set('page', String(page));
  const search = query.toString();
  return search === '' ? '/orders' : `/orders?${search}`;
}

const VIEWS: Record<
  OrderTimeframe,
  { label: string; title: string; caption: string; none: string }
> = {
  upcoming: {
    label: 'Upcoming',
    title: 'Your orders',
    caption: 'Your orders for upcoming events, soonest first',
    none: 'You have no orders for upcoming events.',
  },
  past: {
    label: 'Past',
    title: 'Your past orders',
    caption: 'Your orders for past events, latest first',
    none: 'You have no orders for past events.',
  },
};

/**
 * `/orders`: your orders for events that haven't ended yet, soonest first; `/orders?when=past`
 * those for events that have, latest first. Each links to its order page (and tickets).
 */
export function OrdersPage() {
  const [searchParams] = useSearchParams();
  const when = whenParam(searchParams);
  const page = pageParam(searchParams);
  const orders = useQuery(orderQueries.list(when, page));
  const view = VIEWS[when];

  return (
    <>
      <PageTitle title={view.title} />
      <h1 className="text-3xl font-bold tracking-tight">Your orders</h1>
      <p className="mt-2 text-neutral-700">
        Open a confirmed order to see and download its tickets.
      </p>
      <OrderViews current={when} />
      <section aria-labelledby="orders-heading" className="mt-6">
        <h2 id="orders-heading" className="sr-only">
          Order list
        </h2>
        {orders.isPending ? (
          <p role="status" className="text-neutral-600">
            Loading your orders…
          </p>
        ) : orders.isError ? (
          <div role="alert" className="flex flex-col items-start gap-2 text-red-900">
            <p className="font-medium">
              We couldn’t load your orders. {errorMessage(orders.error)}
            </p>
            <button type="button" onClick={() => void orders.refetch()} className={TEXT_LINK_CLASS}>
              Try again
            </button>
          </div>
        ) : orders.data.items.length === 0 ? (
          <div className="flex flex-col items-start gap-3 text-neutral-700">
            <p>{orders.data.total > 0 ? 'There’s nothing on this page.' : view.none}</p>
            <Link
              to={orders.data.total > 0 ? ordersPath(when) : '/events'}
              className={TEXT_LINK_CLASS}
            >
              {orders.data.total > 0 ? 'Go to the first page' : 'Browse events'}
            </Link>
          </div>
        ) : (
          <>
            <OrderTable orders={orders.data.items} caption={view.caption} />
            <Pagination
              page={page}
              totalPages={orders.data.totalPages}
              hrefFor={(target) => ordersPath(when, target)}
            />
          </>
        )}
      </section>
    </>
  );
}

/** Links between the upcoming and the past list, the current one `aria-current="page"`. */
function OrderViews({ current }: { current: OrderTimeframe }) {
  return (
    <nav aria-label="Orders" className="mt-6">
      <ul className="flex">
        {(['upcoming', 'past'] as const).map((when) => (
          <li key={when} className="-ml-px first:ml-0">
            <Link
              to={ordersPath(when)}
              aria-current={when === current ? 'page' : undefined}
              className="block border border-neutral-900 bg-white px-4 py-2 font-mono font-semibold text-neutral-900 hover:bg-yellow-100 aria-[current=page]:bg-neutral-900 aria-[current=page]:text-yellow-400"
            >
              {VIEWS[when].label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function OrderTable({ orders, caption }: { orders: OrderSummary[]; caption: string }) {
  return (
    // `relative` keeps the visually hidden caption inside the scroll box, or it would widen the page.
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[44rem] border-collapse">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-neutral-300 text-sm text-neutral-600">
          <tr>
            <th scope="col" className={CELL}>
              Event
            </th>
            <th scope="col" className={CELL}>
              Event date
            </th>
            <th scope="col" className={CELL}>
              Ordered
            </th>
            <th scope="col" className={`${CELL} text-right`}>
              Tickets
            </th>
            <th scope="col" className={`${CELL} text-right`}>
              Total
            </th>
            <th scope="col" className={CELL}>
              Status
            </th>
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            <tr key={order.id} className="border-b border-neutral-200">
              <th scope="row" className={`${CELL} font-normal`}>
                <Link to={`/orders/${order.id}`} className={TEXT_LINK_CLASS}>
                  {order.event.title}
                </Link>
                <span className="block text-sm text-neutral-600">{order.event.venue.name}</span>
              </th>
              <td className={CELL}>
                <time dateTime={order.event.startsAt}>
                  {formatEventDateTime(order.event.startsAt, order.event.venue.timezone)}
                </time>
              </td>
              <td className={CELL}>
                <time dateTime={order.createdAt}>{formatOrderedAt(order.createdAt)}</time>
              </td>
              <td className={`${CELL} text-right tabular-nums`}>{order.ticketCount}</td>
              <td className={`${CELL} text-right tabular-nums`}>{formatPrice(order.totalCents)}</td>
              <td className={CELL}>
                <Badge tone={BADGE_TONES[order.status]}>{ORDER_STATUS_LABELS[order.status]}</Badge>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
