import type { ErrorCode } from '@testtix/shared';
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { accountOf, mockAccount, mockAccountRequest } from '../testing/account.js';
import { customer, logInAs } from '../testing/auth.js';
import { axe } from '../testing/axe.js';
import { MOCK_CSRF_TOKEN } from '../testing/msw-server.js';
import { problemResponse } from '../testing/problems.js';
import { renderApp } from '../testing/render.js';

const CONFIRM = '/account/email-change/confirm';
const changed = { ...customer, email: 'ada@new.example.com' };

function main() {
  return within(screen.getByRole('main'));
}

describe('confirm email change page', () => {
  it('confirms the token once and shows the new address everywhere', async () => {
    const requests = mockAccountRequest('post', CONFIRM, () => {
      // From now on the account has the new address.
      logInAs(changed);
      return undefined;
    });
    logInAs(customer);
    mockAccount(
      accountOf(customer, {
        pendingEmailChange: { email: changed.email, expiresAt: '2026-12-08T18:05:00.000Z' },
      }),
    );
    const { user } = renderApp('/confirm-email-change?token=abc123');

    expect(screen.getByRole('status')).toHaveTextContent('Changing your email address…');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Email address changed' }),
    ).toBeVisible();
    expect(requests.map(({ body, csrf }) => ({ body, csrf }))).toEqual([
      { body: { token: 'abc123' }, csrf: MOCK_CSRF_TOKEN },
    ]);
    expect(await axe(document.body)).toHaveNoViolations();

    await user.click(await main().findByRole('link', { name: 'Go to your account' }));
    expect(await screen.findByText('You log in with', { exact: false })).toHaveTextContent(
      'You log in with ada@new.example.com.',
    );
    expect(
      screen.queryByRole('group', { name: 'Change waiting for confirmation' }),
    ).not.toBeInTheDocument();
    expect(requests).toHaveLength(1);
  });

  it('works in a browser where nobody is logged in', async () => {
    mockAccountRequest('post', CONFIRM);
    renderApp('/confirm-email-change?token=abc123');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Email address changed' }),
    ).toBeVisible();
    expect(await main().findByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      '/login?redirectTo=%2Faccount',
    );
  });

  it('explains an incomplete link without calling the API', async () => {
    const requests = mockAccountRequest('post', CONFIRM);
    renderApp('/confirm-email-change');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Email change link incomplete' }),
    ).toBeVisible();
    expect(await main().findByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      '/login?redirectTo=%2Faccount',
    );
    expect(requests).toHaveLength(0);
  });

  it.each<[ErrorCode, number, string]>([
    ['VERIFICATION_TOKEN_EXPIRED', 400, 'Email change link expired'],
    ['VERIFICATION_TOKEN_INVALID', 400, 'Email change link not valid'],
    ['VALIDATION_ERROR', 400, 'Email change link not valid'],
    ['EMAIL_ALREADY_REGISTERED', 409, 'Email address already in use'],
  ])('explains %s and points to the account page', async (code, status, title) => {
    mockAccountRequest('post', CONFIRM, () => problemResponse({ status, code }));
    logInAs(customer);
    renderApp('/confirm-email-change?token=bad');

    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeVisible();
    expect(await main().findByRole('link', { name: 'your account' })).toHaveAttribute(
      'href',
      '/account',
    );
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('offers to try again when the API fails', async () => {
    let calls = 0;
    mockAccountRequest('post', CONFIRM, () => {
      calls += 1;
      return calls === 1 ? problemResponse({ status: 500 }) : undefined;
    });
    const { user } = renderApp('/confirm-email-change?token=abc');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong on our side. Please try again.',
    );
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Email address changed' }),
    ).toBeVisible();
    expect(calls).toBe(2);
  });
});
