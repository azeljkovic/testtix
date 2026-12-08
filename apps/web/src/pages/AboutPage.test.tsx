import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { REPOSITORY_URL } from '../app/links.js';
import { axe } from '../testing/axe.js';
import { renderApp } from '../testing/render.js';
import webPackage from '../../package.json' with { type: 'json' };
import { MAINTAINER, OPENAPI_PATH } from './AboutPage.js';

const GUIDE = `${REPOSITORY_URL}/blob/main/docs/testing-guide.md`;

describe('about page', () => {
  it('explains the app, its sections and where to go next', async () => {
    renderApp('/about');

    await screen.findByRole('heading', { level: 1, name: 'About TestTix' });
    expect(document.title).toBe('About · TestTix');
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual([
      'What you can practise',
      'Getting started',
      'Using the shared demo',
      'Found a bug?',
      'Resources',
      'Credits',
    ]);
    const main = within(screen.getByRole('main'));
    expect(main.getByText('Version ' + webPackage.version)).toBeInTheDocument();

    const table = main.getByRole('table', { name: 'What you can practise' });
    expect(
      within(table)
        .getAllByRole('rowheader')
        .map((cell) => cell.textContent),
    ).toEqual([
      'Event list',
      'Seat map',
      'Seat holds',
      'The last seat',
      'Ticket drops',
      'Checkout',
      'Admin area',
    ]);
    expect(within(table).getByRole('link', { name: 'Event list' })).toHaveAttribute(
      'href',
      '/events',
    );

    expect(main.getByRole('link', { name: 'log-in page' })).toHaveAttribute('href', '/login');
    expect(main.getByRole('link', { name: 'OpenAPI spec' })).toHaveAttribute('href', OPENAPI_PATH);
    // Tests run on http://localhost:3000: the local Mailpit (no login) and API.
    expect(main.getByRole('link', { name: 'Mailpit' })).toHaveAttribute(
      'href',
      'http://localhost:8025/',
    );
    expect(main.getByText(/It needs no login/)).toBeInTheDocument();
    expect(main.getByRole('link', { name: 'Swagger UI' })).toHaveAttribute(
      'href',
      'http://localhost:3000/docs',
    );
    expect(main.getByRole('link', { name: 'test mode' })).toHaveAttribute(
      'href',
      `${GUIDE}#test-mode`,
    );
    expect(main.getByRole('link', { name: 'GitHub issue' })).toHaveAttribute(
      'href',
      `${REPOSITORY_URL}/issues`,
    );
    expect(main.getByRole('link', { name: 'Testing guide' })).toHaveAttribute('href', GUIDE);
    expect(main.getByRole('link', { name: MAINTAINER.name })).toHaveAttribute(
      'href',
      MAINTAINER.url,
    );

    await screen.findByText('API online');
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('is in the main navigation, marked current on the page', async () => {
    const { user, router } = renderApp('/');

    const nav = within(screen.getByRole('navigation', { name: 'Main' }));
    await user.click(nav.getByRole('link', { name: 'About' }));

    await screen.findByRole('heading', { level: 1, name: 'About TestTix' });
    expect(router.state.location.pathname).toBe('/about');
    expect(nav.getByRole('link', { name: 'About' })).toHaveAttribute('aria-current', 'page');
  });

  it('is linked from the footer of every page', async () => {
    const { user, router } = renderApp('/');

    const footer = within(screen.getByRole('contentinfo'));
    await user.click(footer.getByRole('link', { name: 'About' }));

    await screen.findByRole('heading', { level: 1, name: 'About TestTix' });
    expect(router.state.location.pathname).toBe('/about');
  });
});
