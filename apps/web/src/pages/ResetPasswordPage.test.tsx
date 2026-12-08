import {
  type ErrorCode,
  PASSWORD_MIN_LENGTH,
  VERIFICATION_TOKEN_MAX_LENGTH,
} from '@testtix/shared';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { customer, logInAs, logOut } from '../testing/auth.js';
import { axe } from '../testing/axe.js';
import { MOCK_CSRF_TOKEN } from '../testing/msw-server.js';
import { mockResetPassword } from '../testing/password-reset.js';
import { problemResponse } from '../testing/problems.js';
import { renderApp } from '../testing/render.js';

const HELP = `At least ${PASSWORD_MIN_LENGTH} characters.`;

async function setPassword(
  user: ReturnType<typeof renderApp>['user'],
  { next = 'a brand new password', confirm = next }: { next?: string; confirm?: string } = {},
) {
  if (next !== '') await user.type(await screen.findByLabelText('New password'), next);
  if (confirm !== '') await user.type(screen.getByLabelText('Confirm new password'), confirm);
  await user.click(screen.getByRole('button', { name: 'Set new password' }));
}

function main() {
  return within(screen.getByRole('main'));
}

describe('reset password page', () => {
  it('checks the new password and its confirmation before calling the API', async () => {
    const requests = mockResetPassword();
    const { user } = renderApp('/reset-password?token=abc123');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Choose a new password' }),
    ).toBeVisible();
    expect(document.title).toBe('Choose a new password · TestTix');

    await setPassword(user, { next: 'short', confirm: 'shorter' });

    const next = screen.getByLabelText('New password');
    expect(next).toHaveFocus();
    expect(next).toHaveAttribute('aria-invalid', 'true');
    expect(next).toHaveAccessibleDescription(
      `${HELP} Password must be at least ${PASSWORD_MIN_LENGTH} characters`,
    );
    expect(screen.getByLabelText('Confirm new password')).toHaveAccessibleDescription(
      'The passwords don’t match',
    );
    expect(requests).toHaveLength(0);
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('asks for the new password twice', async () => {
    const requests = mockResetPassword();
    const { user } = renderApp('/reset-password?token=abc123');

    await setPassword(user, { confirm: '' });

    const confirm = screen.getByLabelText('Confirm new password');
    expect(confirm).toHaveFocus();
    expect(confirm).toHaveAccessibleDescription('Enter the new password again');
    expect(requests).toHaveLength(0);
  });

  it('sets the password with the token, logs out and shows the login page with a notice', async () => {
    const requests = mockResetPassword(() => {
      // Every session of the account ends, this browser's too.
      logOut();
      return undefined;
    });
    logInAs(customer);
    const { user, router } = renderApp('/reset-password?token=abc123');
    expect(await screen.findByRole('button', { name: 'Ada Lovelace, account menu' })).toBeVisible();

    await setPassword(user, { next: ' a brand new password ' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.historyAction).toBe('REPLACE');
    expect(
      screen.getByText('Your password is reset. Log in with your new password.'),
    ).toHaveAttribute('role', 'status');
    expect(within(screen.getByRole('banner')).getByRole('link', { name: 'Log in' })).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Ada Lovelace, account menu' }),
    ).not.toBeInTheDocument();
    // The password exactly as typed; the confirmation stays in the browser.
    expect(requests.map(({ body, csrf }) => ({ body, csrf }))).toEqual([
      { body: { token: 'abc123', newPassword: ' a brand new password ' }, csrf: MOCK_CSRF_TOKEN },
    ]);
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it.each<[string, ErrorCode, string]>([
    ['expired', 'VERIFICATION_TOKEN_EXPIRED', 'Reset link expired'],
    ['unknown, used or replaced', 'VERIFICATION_TOKEN_INVALID', 'Reset link not valid'],
  ])('explains a link that is %s and links to a new one', async (_case, code, title) => {
    mockResetPassword(() => problemResponse({ status: 400, code }));
    const { user } = renderApp('/reset-password?token=abc123');

    await setPassword(user);

    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeVisible();
    expect(document.title).toBe(`${title} · TestTix`);
    expect(
      main().getByText(/Your password hasn’t changed|your password hasn’t changed/),
    ).toBeVisible();
    expect(main().getByRole('link', { name: 'Ask for a new link' })).toHaveAttribute(
      'href',
      '/forgot-password',
    );
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('treats a token the API refuses as malformed as a broken link', async () => {
    mockResetPassword(() =>
      problemResponse({
        status: 400,
        code: 'VALIDATION_ERROR',
        errors: [{ path: 'token', code: 'too_small', message: 'Too small' }],
      }),
    );
    const { user } = renderApp('/reset-password?token=abc123');

    await setPassword(user);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Reset link not valid' }),
    ).toBeVisible();
  });

  it('explains a link without its token, without calling the API', async () => {
    const requests = mockResetPassword();
    renderApp('/reset-password');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Reset link incomplete' }),
    ).toBeVisible();
    expect(main().getByRole('link', { name: 'Ask for a new link' })).toHaveAttribute(
      'href',
      '/forgot-password',
    );
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument();
    expect(requests).toHaveLength(0);
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('explains a token too long to be real, without calling the API', async () => {
    const requests = mockResetPassword();
    renderApp(`/reset-password?token=${'a'.repeat(VERIFICATION_TOKEN_MAX_LENGTH + 1)}`);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Reset link not valid' }),
    ).toBeVisible();
    expect(requests).toHaveLength(0);
  });

  it('puts a server error about the password on its field and keeps the link', async () => {
    mockResetPassword(() =>
      problemResponse({
        status: 400,
        code: 'VALIDATION_ERROR',
        errors: [{ path: 'newPassword', code: 'too_big', message: 'Server says no' }],
      }),
    );
    const { user } = renderApp('/reset-password?token=abc123');

    await setPassword(user);

    const next = screen.getByLabelText('New password');
    await waitFor(() => {
      expect(next).toHaveAccessibleDescription(`${HELP} Server says no`);
    });
    expect(next).toHaveFocus();
    expect(screen.getByRole('heading', { level: 1, name: 'Choose a new password' })).toBeVisible();
  });

  it('shows other errors above the form and lets the user try again', async () => {
    let calls = 0;
    mockResetPassword(() => {
      calls += 1;
      return calls === 1 ? problemResponse({ status: 500 }) : undefined;
    });
    const { user, router } = renderApp('/reset-password?token=abc123');

    await setPassword(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong on our side. Please try again.',
    );
    await user.click(screen.getByRole('button', { name: 'Set new password' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login');
    });
    expect(calls).toBe(2);
  });
});
