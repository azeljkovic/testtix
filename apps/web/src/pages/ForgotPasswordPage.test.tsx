import { screen, waitFor, within } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { axe } from '../testing/axe.js';
import { MOCK_CSRF_TOKEN } from '../testing/msw-server.js';
import { mockRequestPasswordReset } from '../testing/password-reset.js';
import { problemResponse } from '../testing/problems.js';
import { renderApp } from '../testing/render.js';

async function sendLink(user: ReturnType<typeof renderApp>['user'], email: string) {
  if (email !== '') await user.type(await screen.findByLabelText('Email'), email);
  await user.click(screen.getByRole('button', { name: 'Send reset link' }));
}

describe('forgot password page', () => {
  it('checks the address before calling the API', async () => {
    const requests = mockRequestPasswordReset();
    const { user } = renderApp('/forgot-password');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Forgot your password?' }),
    ).toBeVisible();
    expect(document.title).toBe('Forgot your password · TestTix');

    await sendLink(user, 'not an address');

    const email = screen.getByLabelText('Email');
    expect(email).toHaveFocus();
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveAccessibleDescription('Enter a valid email address');
    expect(requests).toHaveLength(0);
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('sends the normalised address and says what happens next, whoever uses it', async () => {
    const requests = mockRequestPasswordReset();
    const { user, router } = renderApp('/forgot-password');

    await sendLink(user, '  Ada@Example.com ');

    const heading = await screen.findByRole('heading', { level: 1, name: 'Check your email' });
    expect(heading).toHaveFocus();
    expect(document.title).toBe('Check your email · TestTix');
    expect(screen.getByText(/we’ve sent it a link/)).toHaveTextContent(
      'If an account uses ada@example.com, we’ve sent it a link to choose a new password.',
    );
    expect(requests.map(({ body, csrf }) => ({ body, csrf }))).toEqual([
      { body: { email: 'ada@example.com' }, csrf: MOCK_CSRF_TOKEN },
    ]);
    expect(await axe(document.body)).toHaveNoViolations();

    await user.click(screen.getByRole('link', { name: 'Back to log in' }));
    expect(router.state.location.pathname).toBe('/login');
  });

  it('sends another link from the same form', async () => {
    const requests = mockRequestPasswordReset();
    const { user } = renderApp('/forgot-password');
    await sendLink(user, 'ada@example.com');

    await user.click(await screen.findByRole('button', { name: 'send another link' }));

    const email = screen.getByLabelText('Email');
    await waitFor(() => {
      expect(email).toHaveFocus();
    });
    expect(email).toHaveValue('ada@example.com');
    await sendLink(user, '');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Check your email' }),
    ).toBeVisible();
    expect(requests).toHaveLength(2);
  });

  it('shows a refused request above the form', async () => {
    mockRequestPasswordReset(() =>
      problemResponse({
        status: 429,
        code: 'RATE_LIMITED',
        detail: 'Too many requests. Try again in 15 minutes.',
      }),
    );
    const { user } = renderApp('/forgot-password');

    await sendLink(user, 'ada@example.com');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many requests. Try again in 15 minutes.',
    );
    expect(screen.getByLabelText('Email')).toHaveValue('ada@example.com');
  });

  it('puts a server error about the address on its field', async () => {
    mockRequestPasswordReset(() =>
      problemResponse({
        status: 400,
        code: 'VALIDATION_ERROR',
        errors: [{ path: 'email', code: 'invalid_format', message: 'Server says no' }],
      }),
    );
    const { user } = renderApp('/forgot-password');

    await sendLink(user, 'ada@example.com');

    await waitFor(() => {
      expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Server says no');
    });
  });

  it('says so when the API cannot be reached', async () => {
    mockRequestPasswordReset(() => HttpResponse.error());
    const { user } = renderApp('/forgot-password');

    await sendLink(user, 'ada@example.com');

    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn’t reach TestTix/);
  });

  it('links back to the login page', async () => {
    const { user, router } = renderApp('/forgot-password');

    const main = within(screen.getByRole('main'));
    await user.click(await main.findByRole('link', { name: 'Log in' }));

    expect(router.state.location.pathname).toBe('/login');
  });
});
