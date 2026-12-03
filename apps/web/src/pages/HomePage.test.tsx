import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { customer, logInAs } from '../testing/auth.js';
import { axe } from '../testing/axe.js';
import { mockEventList } from '../testing/catalogue.js';
import { concert, eventPage, meetup } from '../testing/catalogue-fixtures.js';
import { fakeClockAt, settleWithFakeClock } from '../testing/fake-clock.js';
import { problemResponse } from '../testing/problems.js';
import { renderApp } from '../testing/render.js';

const onSaleTable = () => screen.findByRole('table', { name: 'On sale now' });

/** The table's body rows, each cell's text (ICU's narrow no-break spaces as plain ones). */
function boardRows(table: HTMLElement) {
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      [...row.querySelectorAll('th, td')].map((cell) => cell.textContent.replace(/\s/g, ' ')),
    );
}

describe('home page', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the next events on sale as a board, soonest first', async () => {
    // Sun, Nov 29, 2026, 7:00 AM EST: the meetup starts that evening.
    fakeClockAt(Date.parse('2026-11-29T12:00:00.000Z'));
    const requests = mockEventList(() => eventPage([meetup, concert]));
    renderApp('/');
    let table = document.body;
    await settleWithFakeClock(() => {
      table = screen.getByRole('table', { name: 'On sale now' });
    });

    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((header) => header.textContent),
    ).toEqual(['When', 'Event', 'Venue', 'From', 'Tickets']);
    expect(boardRows(table)).toEqual([
      [
        '7:00 PM ESTSun, Nov 29, 2026Starts in 12 hours',
        'Meetup · General admissionFlaky Tests ClinicTesting Guild',
        'Loft 23Springfield',
        '$10.00',
        'Choose tickets: Flaky Tests Clinic',
      ],
      [
        '11:30 PM ESTSat, Dec 12, 2026Starts in 13 days',
        'Concert · Reserved seatingMidnight Echoes LiveMidnight Echoes',
        'Riverside HallSpringfield',
        '$59.00',
        'Choose seats: Midnight Echoes Live',
      ],
    ]);
    expect(within(table).getByRole('link', { name: 'Midnight Echoes Live' })).toHaveAttribute(
      'href',
      '/events/midnight-echoes-live',
    );
    expect(
      within(table).getByRole('link', { name: 'Choose seats: Midnight Echoes Live' }),
    ).toHaveAttribute('href', '/events/midnight-echoes-live/seats');
    expect(
      within(table).getByRole('rowheader', { name: /Flaky Tests Clinic/ }),
    ).toBeInTheDocument();
    expect(Object.fromEntries(requests[0] ?? [])).toEqual({
      availability: 'ON_SALE',
      sort: 'date',
      order: 'asc',
      pageSize: '3',
    });
    expect(screen.getByRole('link', { name: 'See all events on sale' })).toHaveAttribute(
      'href',
      '/events?availability=ON_SALE',
    );
  });

  it('searches the event list from the search panel', async () => {
    const { user, router } = renderApp('/');
    const search = within(screen.getByRole('search', { name: 'Events' }));

    await user.type(search.getByRole('searchbox', { name: 'Search events' }), '  echo ');
    await user.click(search.getByRole('button', { name: 'Search' }));

    expect(router.state.location.pathname).toBe('/events');
    expect(router.state.location.search).toBe('?q=echo');
    expect(await screen.findByRole('searchbox', { name: 'Search' })).toHaveValue('echo');
  });

  it('opens the plain event list for a blank search', async () => {
    const { user, router } = renderApp('/');

    await user.click(screen.getByRole('button', { name: 'Search' }));

    expect(router.state.location.pathname).toBe('/events');
    expect(router.state.location.search).toBe('');
  });

  it('offers shortcuts to today’s events and each category', () => {
    fakeClockAt(Date.parse('2026-12-03T15:00:00.000Z'));
    renderApp('/');
    const shortcuts = within(screen.getByRole('list', { name: 'Jump to' }));

    expect(
      shortcuts.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')]),
    ).toEqual([
      ['Today →', '/events?from=2026-12-03&to=2026-12-03'],
      ['Concerts →', '/events?category=CONCERT'],
      ['Talks →', '/events?category=TALK'],
      ['Meetups →', '/events?category=MEETUP'],
    ]);
  });

  it('says so when nothing is on sale', async () => {
    mockEventList();
    renderApp('/');

    expect(
      await screen.findByText('No events are on sale right now. Check back soon.'),
    ).toBeInTheDocument();
  });

  it('points to the event list when the events don’t load', async () => {
    mockEventList(() => problemResponse({ status: 500 }));
    renderApp('/');

    expect(await screen.findByText(/We couldn’t load the events just now/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse all events' })).toHaveAttribute(
      'href',
      '/events',
    );
  });

  it('links each category to the filtered event list', async () => {
    const { user, router } = renderApp('/');
    const categories = within(screen.getByRole('region', { name: 'Browse by category' }));

    expect(categories.getByRole('link', { name: 'Concerts' })).toHaveAttribute(
      'href',
      '/events?category=CONCERT',
    );
    expect(categories.getByRole('link', { name: 'Meetups' })).toHaveAttribute(
      'href',
      '/events?category=MEETUP',
    );
    await user.click(categories.getByRole('link', { name: 'Talks' }));

    expect(router.state.location.pathname).toBe('/events');
    expect(router.state.location.search).toBe('?category=TALK');
    expect(await screen.findByRole('combobox', { name: 'Category' })).toHaveTextContent('Talk');
  });

  it('explains the three steps of buying tickets', () => {
    renderApp('/');
    const steps = within(screen.getByRole('region', { name: 'How it works' }));

    expect(
      steps.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual(['Pick your seats', 'Hold them while you pay', 'Get your e-tickets']);
  });

  it('offers to create an account only to visitors who aren’t logged in', async () => {
    renderApp('/');
    expect(await screen.findByRole('link', { name: 'Create an account' })).toHaveAttribute(
      'href',
      '/register',
    );
  });

  it('leaves the account button out for logged-in users', async () => {
    logInAs(customer);
    renderApp('/');

    expect(await screen.findByRole('button', { name: /account menu/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Create an account' })).not.toBeInTheDocument();
  });

  it('has no axe violations', async () => {
    mockEventList(() => eventPage([meetup, concert]));
    const { container } = renderApp('/');
    await onSaleTable();

    expect(await axe(container)).toHaveNoViolations();
  });
});
