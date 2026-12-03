import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { soldPercent } from '../../admin/format.js';
import { mockAdminRequest } from '../../testing/admin.js';
import { draftEvent, eventSummary, page, publishedEvent } from '../../testing/admin-fixtures.js';
import { admin, logInAs } from '../../testing/auth.js';
import { advanceClock, fakeClockAt, settleWithFakeClock } from '../../testing/fake-clock.js';
import { problemResponse } from '../../testing/problems.js';
import { renderApp } from '../../testing/render.js';

const CAPTION = 'Upcoming published events, soonest first';

/** The table's rows, each cell's text (ICU's narrow no-break spaces as plain ones). */
function tableRows() {
  const table = screen.getByRole('table', { name: CAPTION });
  return within(table)
    .getAllByRole('row')
    .map((row) =>
      Array.from(row.querySelectorAll('th, td'), (cell) => cell.textContent.replace(/\s/g, ' ')),
    );
}

/** Midnight Echoes Live with `held` and `sold` of its 30 tickets. */
function published(held: number, sold: number) {
  return {
    ...eventSummary(publishedEvent),
    tickets: { total: 30, available: 30 - held - sold, held, sold },
  };
}

/** A second upcoming event, starting within a day of the faked clock. */
const tonight = {
  ...eventSummary(draftEvent),
  id: '01970000-0000-7000-8000-0000000000d9',
  title: 'Tonight Only',
  status: 'PUBLISHED' as const,
  startsAt: '2026-12-11T01:00:00.000Z',
  endsAt: '2026-12-11T03:00:00.000Z',
  tickets: { total: 0, available: 0, held: 0, sold: 0 },
};

// Thu, Dec 10, 2026, 12:00 PM EST.
const NOW = Date.parse('2026-12-10T17:00:00.000Z');

describe('admin overview', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('lists upcoming published events with their ticket counts', async () => {
    fakeClockAt(NOW);
    logInAs(admin);
    const requests = mockAdminRequest('get', '/api/admin/events', () =>
      page([tonight, published(2, 5)]),
    );
    renderApp('/admin');

    await settleWithFakeClock(() => {
      expect(screen.getByRole('table', { name: CAPTION })).toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();
    expect(document.title).toBe('Admin: overview · TestTix');
    const nav = screen.getByRole('navigation', { name: 'Admin' });
    expect(within(nav).getByRole('link', { name: 'Overview', current: 'page' })).toHaveAttribute(
      'href',
      '/admin',
    );
    expect(within(nav).getByRole('link', { name: 'Events' })).not.toHaveAttribute('aria-current');
    expect(requests.map(({ url }) => url.search)).toEqual([
      '?status=PUBLISHED&when=upcoming&page=1',
    ]);

    expect(tableRows()).toEqual([
      ['Starts', 'Event', 'Tickets', 'Available', 'Held', 'Sold'],
      [
        '8:00 PM ESTThu, Dec 10, 2026Starts in 8 hours',
        'Tonight OnlyThe MittensRiverside Hall, Springfield',
        '0',
        '0',
        '0',
        '0',
      ],
      [
        '11:30 PM ESTSat, Dec 12, 2026Starts in 2 days',
        'Midnight Echoes LiveMidnight EchoesRiverside Hall, Springfield',
        '30',
        '23',
        '2',
        '516%',
      ],
    ]);
    expect(screen.getByRole('link', { name: 'Midnight Echoes Live' })).toHaveAttribute(
      'href',
      `/admin/events/${publishedEvent.id}`,
    );
    expect(screen.getByRole('link', { name: 'all events' })).toHaveAttribute(
      'href',
      '/admin/events',
    );
    expect(screen.getByRole('link', { name: 'New event' })).toHaveAttribute(
      'href',
      '/admin/events/new',
    );
  });

  it('fetches the counts again every 15 seconds', async () => {
    fakeClockAt(NOW);
    logInAs(admin);
    const answers = [page([published(2, 5)]), page([published(4, 6)])];
    const requests = mockAdminRequest('get', '/api/admin/events', () => answers.shift());
    renderApp('/admin');
    await settleWithFakeClock(() => {
      expect(tableRows()[1]?.slice(2)).toEqual(['30', '23', '2', '516%']);
    });

    advanceClock(14_000);
    expect(requests).toHaveLength(1);
    advanceClock(1000);
    await settleWithFakeClock(() => {
      expect(tableRows()[1]?.slice(2)).toEqual(['30', '20', '4', '620%']);
    });
    expect(requests).toHaveLength(2);
  });

  it('keeps the last counts when a refresh fails, and retries', async () => {
    fakeClockAt(NOW);
    logInAs(admin);
    const answers: unknown[] = [
      page([published(2, 5)]),
      problemResponse({ status: 500 }),
      page([published(0, 7)]),
    ];
    mockAdminRequest('get', '/api/admin/events', () => answers.shift());
    renderApp('/admin');
    await settleWithFakeClock(() => {
      expect(screen.getByRole('table', { name: CAPTION })).toBeInTheDocument();
    });

    advanceClock(15_000);
    await settleWithFakeClock(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'We couldn’t update the ticket counts; these may be out of date.',
      );
    });
    expect(tableRows()[1]?.slice(2)).toEqual(['30', '23', '2', '516%']);

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await settleWithFakeClock(() => {
      expect(tableRows()[1]?.slice(2)).toEqual(['30', '23', '0', '723%']);
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('offers a retry when the events don’t load', async () => {
    logInAs(admin);
    const answers: unknown[] = [problemResponse({ status: 500 }), page([published(0, 0)])];
    mockAdminRequest('get', '/api/admin/events', () => answers.shift());
    const { user } = renderApp('/admin');

    expect(await screen.findByRole('alert')).toHaveTextContent('We couldn’t load the events.');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('table', { name: CAPTION })).toBeInTheDocument();
  });

  it('says when no published events are coming up', async () => {
    logInAs(admin);
    mockAdminRequest('get', '/api/admin/events', () => page([]));
    renderApp('/admin');

    expect(await screen.findByText('No published events are coming up.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('pages through the events', async () => {
    logInAs(admin);
    const requests = mockAdminRequest('get', '/api/admin/events', ({ url }) =>
      page([published(0, 0)], {
        page: Number(url.searchParams.get('page')),
        pageSize: 1,
        total: 2,
      }),
    );
    const { user, router } = renderApp('/admin');

    await user.click(await screen.findByRole('link', { name: 'Page 2' }));
    await expect.poll(() => router.state.location.search).toBe('?page=2');
    await expect
      .poll(() => requests.map(({ url }) => url.searchParams.get('page')))
      .toEqual(['1', '2']);
    await user.click(screen.getByRole('link', { name: 'Page 1' }));
    await expect.poll(() => router.state.location.search).toBe('');
  });
});

describe('soldPercent', () => {
  it('rounds down, so only a sold-out event shows 100%', () => {
    expect(soldPercent({ sold: 0, total: 0 })).toBeNull();
    expect(soldPercent({ sold: 0, total: 30 })).toBe(0);
    expect(soldPercent({ sold: 5, total: 30 })).toBe(16);
    expect(soldPercent({ sold: 999, total: 1000 })).toBe(99);
    expect(soldPercent({ sold: 1000, total: 1000 })).toBe(100);
  });
});
