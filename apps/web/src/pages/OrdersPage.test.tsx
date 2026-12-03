import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { customer, logInAs } from '../testing/auth.js';
import { axe } from '../testing/axe.js';
import { concert, meetup } from '../testing/catalogue-fixtures.js';
import { holdOf } from '../testing/holds.js';
import { mockOrderList, orderOf, orderPage } from '../testing/orders.js';
import { problemResponse } from '../testing/problems.js';
import { renderApp } from '../testing/render.js';
import { concertSeatMap, fixtureSeatId, meetupSeatMap } from '../testing/seat-fixtures.js';

const LOFT = '01970000-0000-7000-8000-0000000000b3';
// Midday UTC, so the order date is the same day in every time zone the tests may run in.
const ORDERED_AT = Date.parse('2026-11-20T12:00:00.000Z');

const confirmedConcert = orderOf(
  holdOf(concertSeatMap, { seats: [fixtureSeatId(1, 'B', 1)] }, { createdAt: ORDERED_AT }),
  concert,
  { id: '01970000-0000-7000-8000-000000000c02', status: 'CONFIRMED' },
);
const failedMeetup = orderOf(
  holdOf(meetupSeatMap, { ga: [{ sectionId: LOFT, quantity: 2 }] }, { createdAt: ORDERED_AT }),
  meetup,
  { id: '01970000-0000-7000-8000-000000000c03', status: 'FAILED' },
);

const UPCOMING_TABLE = 'Your orders for upcoming events, soonest first';
const PAST_TABLE = 'Your orders for past events, latest first';

function rows(name = UPCOMING_TABLE) {
  const table = screen.getByRole('table', { name });
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) => [...row.querySelectorAll('th, td')].map((cell) => cell.textContent));
}

describe('your orders', () => {
  it('sends visitors who aren’t logged in to log in first', async () => {
    const { router } = renderApp('/orders');

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(router.state.location.search).toBe('?redirectTo=%2Forders');
  });

  it('says so when there are no orders for upcoming events', async () => {
    logInAs(customer);
    renderApp('/orders');

    expect(await screen.findByText('You have no orders for upcoming events.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse events' })).toHaveAttribute('href', '/events');
  });

  it('lists the orders for upcoming events, each linking to its order page', async () => {
    logInAs(customer);
    const requests = mockOrderList(() => orderPage([confirmedConcert, failedMeetup]));
    renderApp('/orders');
    await screen.findByRole('table', { name: UPCOMING_TABLE });

    expect(requests).toEqual([{ page: 1, when: 'upcoming' }]);
    const views = screen.getByRole('navigation', { name: 'Orders' });
    expect(within(views).getByRole('link', { name: 'Upcoming' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(document.title).toBe('Your orders · TestTix');
    expect(rows()).toEqual([
      [
        'Midnight Echoes LiveRiverside Hall',
        'Sat, Dec 12, 2026, 11:30 PM EST',
        expect.stringMatching(/^Nov 20, 2026, /),
        '1',
        '$89.00',
        'Confirmed',
      ],
      [
        'Flaky Tests ClinicLoft 23',
        'Sun, Nov 29, 2026, 7:00 PM EST',
        expect.stringMatching(/^Nov 20, 2026, /),
        '2',
        '$20.00',
        'Payment failed',
      ],
    ]);
    expect(screen.getByRole('link', { name: 'Midnight Echoes Live' })).toHaveAttribute(
      'href',
      `/orders/${confirmedConcert.id}`,
    );
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();

    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('switches to the orders for past events and back', async () => {
    logInAs(customer);
    const requests = mockOrderList((_, when) =>
      orderPage(when === 'past' ? [failedMeetup] : [confirmedConcert]),
    );
    const { user, router } = renderApp('/orders');
    await screen.findByRole('table', { name: UPCOMING_TABLE });
    const views = screen.getByRole('navigation', { name: 'Orders' });

    await user.click(within(views).getByRole('link', { name: 'Past' }));

    await screen.findByRole('table', { name: PAST_TABLE });
    expect(router.state.location.search).toBe('?when=past');
    expect(document.title).toBe('Your past orders · TestTix');
    expect(within(views).getByRole('link', { name: 'Past' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(views).getByRole('link', { name: 'Upcoming' })).not.toHaveAttribute(
      'aria-current',
    );
    expect(rows(PAST_TABLE).map((row) => row[0])).toEqual(['Flaky Tests ClinicLoft 23']);
    expect(await axe(document.body)).toHaveNoViolations();

    await user.click(within(views).getByRole('link', { name: 'Upcoming' }));

    await screen.findByRole('table', { name: UPCOMING_TABLE });
    expect(router.state.location.search).toBe('');
    expect(requests.map(({ when }) => when)).toEqual(['upcoming', 'past', 'upcoming']);
  });

  it('says so when there are no orders for past events', async () => {
    logInAs(customer);
    renderApp('/orders?when=past');

    expect(await screen.findByText('You have no orders for past events.')).toBeInTheDocument();
  });

  it('pages through the orders with ?page, keeping the view', async () => {
    logInAs(customer);
    const requests = mockOrderList((page) =>
      orderPage([failedMeetup], { page, pageSize: 1, total: 2 }),
    );
    const { user, router } = renderApp('/orders?when=past&page=2');
    await screen.findByRole('table');
    expect(requests).toEqual([{ page: 2, when: 'past' }]);

    await user.click(screen.getByRole('link', { name: 'Previous page' }));

    await screen.findByRole('link', { name: 'Page 1', current: 'page' });
    expect(router.state.location.search).toBe('?when=past');
    expect(requests).toEqual([
      { page: 2, when: 'past' },
      { page: 1, when: 'past' },
    ]);
  });

  it('offers the first page past the last one', async () => {
    logInAs(customer);
    mockOrderList((page) => orderPage([], { page, total: 3 }));
    renderApp('/orders?when=past&page=9');

    expect(await screen.findByText('There’s nothing on this page.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the first page' })).toHaveAttribute(
      'href',
      '/orders?when=past',
    );
  });

  it('offers a retry when the list can’t be loaded', async () => {
    logInAs(customer);
    let failed = false;
    mockOrderList(() => {
      if (failed) return orderPage([confirmedConcert]);
      failed = true;
      return problemResponse({ status: 500 });
    });
    const { user } = renderApp('/orders');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('We couldn’t load your orders.');
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('link', { name: 'Midnight Echoes Live' })).toBeInTheDocument();
  });
});
