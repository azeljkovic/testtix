import { type Query, type QueryClient, queryOptions } from '@tanstack/react-query';

import { ApiError } from '../api/errors.js';
import { fetchCurrentHold, type Hold } from '../api/holds.js';
import type { Order } from '../api/orders.js';
import { fetchSeatMap } from '../api/seats.js';
import { queueQueries } from '../waiting-room/queries.js';

/** The key of every seat map query of the event, whatever the admission token: for invalidation. */
const seatMapKey = (eventId: string) => ['seats', 'map', eventId] as const;

/** The key of `latestHold()` for every user: for invalidation. */
const LATEST_HOLD_KEY = ['seats', 'latest-hold'] as const;

/** Query options for seat maps (`GET /events/{eventId}/seats`) and holds. */
export const seatQueries = {
  seatMapKey,
  latestHoldKey: LATEST_HOLD_KEY,
  /**
   * `admissionToken`: from the waiting room of a ticket drop; null for other events. A 403
   * `queue-required` first checks the event (it may have become a drop) and your queue entry again
   * (`recheckAdmission()`), so the page knows where to go by the time the query fails.
   */
  seatMap: (eventId: string, admissionToken: string | null) =>
    queryOptions({
      queryKey: [...seatMapKey(eventId), admissionToken],
      queryFn: async ({ client, signal }) => {
        try {
          return await fetchSeatMap(eventId, admissionToken, signal);
        } catch (error) {
          if (isQueueRequired(error)) await recheckAdmission(client, eventId);
          throw error;
        }
      },
      // Seats change hands all the time: always refetch on mount and when the window regains focus.
      staleTime: 0,
    }),
  /** Your active hold for the event (`null` when there is none); only for a logged-in user. */
  currentHold: (eventId: string) =>
    queryOptions({
      queryKey: ['seats', 'hold', eventId],
      queryFn: ({ signal }) => fetchCurrentHold(eventId, signal),
      // Another tab may have released or replaced it.
      staleTime: 0,
    }),
  /**
   * Your most recent active hold of any event (`null` when there is none), for the header's hold
   * indicator. Keyed by user, so logging in as someone else never shows the last user's hold.
   * `followHoldChanges()` refetches it when the app changes a hold.
   */
  latestHold: (userId: string) =>
    queryOptions({
      queryKey: [...LATEST_HOLD_KEY, userId],
      queryFn: ({ signal }) => fetchCurrentHold(undefined, signal),
      staleTime: 0,
    }),
};

/**
 * Keeps `latestHold()` in step with the rest of the app: refetches it when a `currentHold()` query
 * gets a newer hold, or no hold for the latest one's event (held, replaced, released, expired), and
 * when an order for the latest hold's event is past `PENDING_PAYMENT` (paying takes the hold away).
 * Returns the unsubscribe function.
 */
export function followHoldChanges(client: QueryClient): () => void {
  return client.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || event.action.type !== 'success') return;
    // The cache's queries are typed `any`.
    const { queryKey, state } = event.query as Query;
    let stale: (latest: Hold | null | undefined) => boolean;
    if (queryKey[0] === 'seats' && queryKey[1] === 'hold') {
      const eventId = queryKey[2] as string;
      const hold = state.data as Hold | null | undefined;
      if (hold === undefined) return;
      stale = (latest) =>
        hold === null
          ? latest?.eventId === eventId
          : latest?.id !== hold.id &&
            (latest === undefined || latest === null || hold.createdAt >= latest.createdAt);
    } else if (queryKey[0] === 'orders' && queryKey[1] === 'detail') {
      const order = state.data as Order | undefined;
      if (order === undefined || order.status === 'PENDING_PAYMENT') return;
      stale = (latest) => latest?.eventId === order.event.id;
    } else {
      return;
    }
    for (const [key, latest] of client.getQueriesData<Hold | null>({ queryKey: LATEST_HOLD_KEY })) {
      if (stale(latest)) void client.invalidateQueries({ queryKey: key, exact: true });
    }
  });
}

/** A 403 `queue-required`: a ticket drop's seat map or hold without a valid admission. */
export function isQueueRequired(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'QUEUE_REQUIRED';
}

/**
 * Refetches the catalogue's events and your queue entry for `eventId` after a 403
 * `queue-required`: the event may have become a drop, or your admission ended. Resolves once both
 * are back, so `useAdmission()` then sends you to the waiting room.
 */
export async function recheckAdmission(client: QueryClient, eventId: string): Promise<void> {
  await Promise.all([
    client.invalidateQueries({ queryKey: ['catalogue', 'event'] }),
    client.invalidateQueries({ queryKey: queueQueries.entry(eventId).queryKey }),
  ]);
}
