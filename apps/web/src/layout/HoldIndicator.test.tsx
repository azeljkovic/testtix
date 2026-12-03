import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { customer, logInAs } from '../testing/auth.js';
import { axe } from '../testing/axe.js';
import { concert } from '../testing/catalogue-fixtures.js';
import { advanceClock, fakeClockAt, settleWithFakeClock } from '../testing/fake-clock.js';
import { holdOf, mockCreateHold, mockCurrentHold, mockReleaseHold } from '../testing/holds.js';
import { server } from '../testing/msw-server.js';
import { FIXTURE_ORDER_ID, orderOf } from '../testing/orders.js';
import { problemResponse } from '../testing/problems.js';
import { renderApp } from '../testing/render.js';
import { concertSeatMap, fixtureSeatId } from '../testing/seat-fixtures.js';
import { holdWarning } from './HoldIndicator.js';

const CHECKOUT = '/events/midnight-echoes-live/checkout';
const B1 = fixtureSeatId(1, 'B', 1);
const B2 = fixtureSeatId(1, 'B', 2);

/** The fake clock's start in the countdown tests. */
const NOW = Date.parse('2026-11-22T18:00:00.000Z');

/** Seats B1 and B2 of the concert, held `agoMs` before `now` (holds last 10 minutes). */
function concertHold({ now = Date.now(), agoMs = 60_000 } = {}) {
  return holdOf(concertSeatMap, { seats: [B1, B2] }, { createdAt: now - agoMs });
}

/** The header's pill, whatever the time left. */
function pill() {
  return screen.queryByRole('link', { name: /^Tickets held, / });
}

/**
 * Answers `GET /api/holds/current` without `eventId` (the header's request) from `latest()`, and
 * returns how many such requests came. Requests for one event get a 404.
 */
function mockLatestHold(latest: () => ReturnType<typeof concertHold> | null): { count: number } {
  const requests = { count: 0 };
  server.use(
    http.get('/api/holds/current', ({ request }) => {
      if (new URL(request.url).searchParams.has('eventId')) return problemResponse({ status: 404 });
      requests.count++;
      const hold = latest();
      return hold === null ? problemResponse({ status: 404 }) : HttpResponse.json(hold);
    }),
  );
  return requests;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('hold indicator', () => {
  it('shows nothing to visitors and asks for no hold', async () => {
    const eventIds = mockCurrentHold(concertHold());
    renderApp('/events');

    expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument();
    expect(pill()).not.toBeInTheDocument();
    expect(eventIds).toEqual([]);
  });

  it('shows nothing while you hold no tickets', async () => {
    logInAs(customer);
    const latest = mockLatestHold(() => null);
    renderApp('/events');

    await waitFor(() => {
      expect(latest.count).toBe(1);
    });
    expect(await screen.findByRole('button', { name: /account menu/ })).toBeInTheDocument();
    expect(pill()).not.toBeInTheDocument();
  });

  it('shows your latest hold on any page, as a link to its checkout', async () => {
    logInAs(customer);
    // Held 4 minutes ago: about 6 of the 10 minutes are left.
    const eventIds = mockCurrentHold(concertHold({ agoMs: 240_000 }));
    const { user } = renderApp('/orders');

    const link = await screen.findByRole('link', {
      name: /^Tickets held, [56]:\d\d left: Midnight Echoes Live$/,
    });
    expect(eventIds).toContain(null);
    expect(link).toHaveAttribute('href', CHECKOUT);
    expect(link).toHaveTextContent(/^Tickets held·[56]:\d\d$/);
    expect(await axe(document.body)).toHaveNoViolations();

    await user.click(link);
    expect(await screen.findByRole('heading', { level: 1, name: 'Check out' })).toBeInTheDocument();
    expect(pill()).toHaveAttribute('aria-current', 'page');
  });

  it('counts down, warns once at 2 minutes left and goes when the hold expires', async () => {
    fakeClockAt(NOW);
    logInAs(customer);
    let hold: ReturnType<typeof concertHold> | null = concertHold({ now: NOW, agoMs: 450_000 });
    const latest = mockLatestHold(() => hold);
    renderApp('/');
    const warning = holdWarning(concert.title);

    await settleWithFakeClock(() => {
      expect(pill()).toHaveAccessibleName('Tickets held, 2:30 left: Midnight Echoes Live');
    });
    vi.setSystemTime(NOW);
    expect(screen.queryByText(warning)).not.toBeInTheDocument();

    advanceClock(29_000);
    expect(pill()).toHaveAccessibleName('Tickets held, 2:01 left: Midnight Echoes Live');
    expect(screen.queryByText(warning)).not.toBeInTheDocument();

    advanceClock(1000);
    expect(pill()).toHaveAccessibleName('Tickets held, 2:00 left: Midnight Echoes Live');
    // Announced politely, once: the text stays put while the clock runs on.
    const region = screen.getByText(warning);
    expect(region).toHaveAttribute('aria-live', 'polite');
    advanceClock(60_000);
    expect(screen.getByText(warning)).toBe(region);

    const before = latest.count;
    hold = null;
    advanceClock(60_000);
    expect(pill()).not.toBeInTheDocument();
    expect(screen.queryByText(warning)).not.toBeInTheDocument();
    // It looks for another hold.
    await settleWithFakeClock(() => {
      expect(latest.count).toBe(before + 1);
    });
  });

  it('gives no warning for a hold that already had less than 2 minutes left', async () => {
    fakeClockAt(NOW);
    logInAs(customer);
    mockLatestHold(() => concertHold({ now: NOW, agoMs: 510_000 }));
    renderApp('/');

    await settleWithFakeClock(() => {
      expect(pill()).toHaveAccessibleName('Tickets held, 1:30 left: Midnight Echoes Live');
    });
    advanceClock(30_000);
    expect(screen.queryByText(holdWarning(concert.title))).not.toBeInTheDocument();
  });

  it('follows the holds you make and release on the seat map', async () => {
    logInAs(customer);
    let held: ReturnType<typeof concertHold> | null = null;
    mockLatestHold(() => held);
    mockCreateHold(concert.id, (body) => {
      held = holdOf(concertSeatMap, body);
      return held;
    });
    mockReleaseHold(() => {
      held = null;
      return undefined;
    });
    const { user } = renderApp('/events/midnight-echoes-live/seats');

    const seat = await screen.findByRole('gridcell', { name: /^Stalls, row B, seat 1,/ });
    await user.click(seat);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Hold seats' })).toBeEnabled();
    });
    expect(pill()).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Hold seats' }));

    expect(
      await screen.findByRole('link', {
        name: /^Tickets held, \d+:\d\d left: Midnight Echoes Live$/,
      }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Release hold' }));
    await waitFor(() => {
      expect(pill()).not.toBeInTheDocument();
    });
  });

  it('goes once the order for the held tickets is paid', async () => {
    logInAs(customer);
    const hold = concertHold();
    let paid = false;
    mockLatestHold(() => (paid ? null : hold));
    const pending = orderOf(hold, concert, { retryAfterMs: 300 });
    const confirmed = orderOf(hold, concert, { status: 'CONFIRMED' });
    // Answered by hand (not `mockOrder()`), so the hold goes exactly when the order is paid.
    let orderRequests = 0;
    server.use(
      http.get(`/api/orders/${FIXTURE_ORDER_ID}`, () => {
        orderRequests++;
        if (orderRequests === 1) return HttpResponse.json(pending);
        // Paying takes the tickets off the hold.
        paid = true;
        return HttpResponse.json(confirmed);
      }),
    );
    renderApp(`/orders/${FIXTURE_ORDER_ID}`);

    expect(await screen.findByRole('link', { name: /^Tickets held, / })).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { level: 1, name: /confirmed/i }, { timeout: 2000 }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(pill()).not.toBeInTheDocument();
    });
  });
});
