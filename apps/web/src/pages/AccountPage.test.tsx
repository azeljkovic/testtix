import { PASSWORD_MIN_LENGTH } from '@testtix/shared';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { formatLinkExpiry } from '../account/EmailSection.js';
import { accountOf, mockAccount, mockAccountRequest } from '../testing/account.js';
import { admin, customer, logInAs } from '../testing/auth.js';
import { axe } from '../testing/axe.js';
import { MOCK_CSRF_TOKEN, server } from '../testing/msw-server.js';
import { problemResponse } from '../testing/problems.js';
import { renderApp } from '../testing/render.js';

const unverified = { ...customer, emailVerified: false };
const pendingChange = { email: 'ada@new.example.com', expiresAt: '2026-12-08T18:05:00.000Z' };

type User = ReturnType<typeof renderApp>['user'];

/** Renders `/account` and waits for the account to load. */
async function openAccountPage() {
  const rendered = renderApp('/account');
  await screen.findByRole('region', { name: 'Your name' });
  return rendered;
}

function section(name: 'Your name' | 'Email address' | 'Password') {
  return within(screen.getByRole('region', { name }));
}

function details() {
  return screen.getAllByRole('definition').map((dd) => dd.textContent);
}

async function changeEmail(user: User, { newEmail = 'ada@new.example.com', password = 'secret' }) {
  const email = section('Email address');
  if (newEmail) await user.type(email.getByLabelText('New email address'), newEmail);
  if (password) await user.type(email.getByLabelText('Current password'), password);
  await user.click(email.getByRole('button', { name: 'Send confirmation link' }));
}

async function changePassword(
  user: User,
  {
    current = 'old password',
    next = 'new password',
    confirm,
  }: { current?: string; next?: string; confirm?: string },
) {
  confirm ??= next;
  const password = section('Password');
  if (current) await user.type(password.getByLabelText('Current password'), current);
  if (next) await user.type(password.getByLabelText('New password'), next);
  if (confirm) await user.type(password.getByLabelText('Confirm new password'), confirm);
  await user.click(password.getByRole('button', { name: 'Change password' }));
}

describe('account page', () => {
  it('lists the user details and offers every change', async () => {
    logInAs(admin);
    await openAccountPage();

    expect(screen.getByRole('heading', { level: 1, name: 'Your account' })).toBeVisible();
    expect(details()).toEqual(['Grace Hopper', 'grace@example.com', 'Verified', 'Admin']);
    expect(
      screen.queryByRole('heading', { name: 'Verify your email address' }),
    ).not.toBeInTheDocument();
    expect(section('Your name').getByLabelText('Name')).toHaveValue('Grace Hopper');
    expect(section('Email address').getByText('grace@example.com')).toBeVisible();
    expect(section('Email address').getByLabelText('New email address')).toHaveValue('');
    expect(section('Password').getByLabelText('New password')).toHaveAccessibleDescription(
      `At least ${PASSWORD_MIN_LENGTH} characters. Changing it logs you out on your other devices.`,
    );
    expect(screen.queryByText(/shared test account/)).not.toBeInTheDocument();
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('says when the account cannot be loaded, and tries again', async () => {
    logInAs(customer);
    server.use(http.get('/api/account', () => problemResponse({ status: 500 }), { once: true }));
    const { user } = renderApp('/account');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong on our side. Please try again.',
    );
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('region', { name: 'Your name' })).toBeVisible();
  });

  describe('verification', () => {
    it('asks an unverified user to verify and resends the email', async () => {
      server.use(
        http.post('/api/auth/verify-email/resend', () => new HttpResponse(null, { status: 204 })),
      );
      logInAs(unverified);
      const { user } = renderApp('/account');

      expect(
        await screen.findByRole('heading', { level: 2, name: 'Verify your email address' }),
      ).toBeInTheDocument();
      expect(screen.getByText('Not verified')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Send a new verification email' }));
      expect(await screen.findByText(/We sent a new link to ada@example.com/)).toBeInTheDocument();
    });

    it('explains when the email cannot be sent', async () => {
      server.use(
        http.post('/api/auth/verify-email/resend', () => problemResponse({ status: 503 })),
      );
      logInAs(unverified);
      const { user } = renderApp('/account');

      await user.click(
        await screen.findByRole('button', { name: 'Send a new verification email' }),
      );

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'We couldn’t send the email right now. Please try again in a few minutes.',
      );
    });

    it('picks up a verification made elsewhere', async () => {
      server.use(
        http.post('/api/auth/verify-email/resend', () => {
          logInAs(customer);
          return problemResponse({ status: 409, code: 'EMAIL_ALREADY_VERIFIED' });
        }),
      );
      logInAs(unverified);
      const { user } = renderApp('/account');

      await user.click(
        await screen.findByRole('button', { name: 'Send a new verification email' }),
      );

      expect(await screen.findByText('Verified')).toBeInTheDocument();
      expect(
        screen.queryByRole('heading', { name: 'Verify your email address' }),
      ).not.toBeInTheDocument();
    });
  });

  describe('name', () => {
    it('checks the name before calling the API', async () => {
      const requests = mockAccountRequest('patch', '/account');
      logInAs(customer);
      const { user } = await openAccountPage();
      const name = section('Your name').getByLabelText('Name');

      await user.clear(name);
      await user.type(name, '   ');
      await user.click(screen.getByRole('button', { name: 'Save name' }));

      expect(name).toHaveFocus();
      expect(name).toHaveAccessibleDescription('Enter your name');
      expect(requests).toHaveLength(0);
    });

    it('saves the name and shows it at once, in the header too', async () => {
      const renamed = { ...customer, name: 'Ada King' };
      const requests = mockAccountRequest('patch', '/account', () => {
        logInAs(renamed);
        return accountOf(renamed);
      });
      logInAs(customer);
      const { user } = await openAccountPage();
      const name = section('Your name').getByLabelText('Name');

      await user.clear(name);
      await user.type(name, '  Ada King ');
      await user.click(screen.getByRole('button', { name: 'Save name' }));

      expect(await section('Your name').findByRole('status')).toHaveTextContent(
        'Your name is saved.',
      );
      expect(requests.map(({ body, csrf }) => ({ body, csrf }))).toEqual([
        { body: { name: 'Ada King' }, csrf: MOCK_CSRF_TOKEN },
      ]);
      expect(name).toHaveValue('Ada King');
      expect(details()[0]).toBe('Ada King');
      expect(
        within(screen.getByRole('banner')).getByRole('button', { name: 'Ada King, account menu' }),
      ).toBeVisible();
    });

    it('shows a rejected name on its field', async () => {
      mockAccountRequest('patch', '/account', () =>
        problemResponse({
          status: 400,
          code: 'VALIDATION_ERROR',
          errors: [
            { path: 'name', code: 'too_big', message: 'Name must be at most 100 characters' },
          ],
        }),
      );
      logInAs(customer);
      const { user } = await openAccountPage();

      await user.click(screen.getByRole('button', { name: 'Save name' }));

      const name = section('Your name').getByLabelText('Name');
      await waitFor(() => {
        expect(name).toHaveAccessibleDescription('Name must be at most 100 characters');
      });
      expect(name).toHaveFocus();
      expect(section('Your name').getByRole('status')).toBeEmptyDOMElement();
    });
  });

  describe('email address', () => {
    it('checks the fields before calling the API', async () => {
      const requests = mockAccountRequest('post', '/account/email-change');
      logInAs(customer);
      const { user } = await openAccountPage();

      await changeEmail(user, { newEmail: 'not-an-email', password: '' });

      const email = section('Email address');
      expect(email.getByLabelText('New email address')).toHaveFocus();
      expect(email.getByLabelText('New email address')).toHaveAccessibleDescription(
        'We’ll email a link to the new address. Your email changes when you open it. Enter a valid email address',
      );
      expect(email.getByLabelText('Current password')).toHaveAccessibleDescription(
        'Enter your current password',
      );
      expect(requests).toHaveLength(0);
    });

    it('sends the link and shows the change as pending', async () => {
      const requests = mockAccountRequest('post', '/account/email-change', () =>
        accountOf(customer, { pendingEmailChange: pendingChange }),
      );
      logInAs(customer);
      const { user } = await openAccountPage();

      await changeEmail(user, { newEmail: ' Ada@New.Example.com ' });

      const email = section('Email address');
      expect(await email.findByRole('status')).toHaveTextContent(
        'We sent a confirmation link to ada@new.example.com. Open it to finish the change.',
      );
      expect(requests.map(({ body, csrf }) => ({ body, csrf }))).toEqual([
        {
          body: { newEmail: 'ada@new.example.com', currentPassword: 'secret' },
          csrf: MOCK_CSRF_TOKEN,
        },
      ]);
      const pending = email.getByRole('group', { name: 'Change waiting for confirmation' });
      expect(pending).toHaveTextContent(
        `We sent a link to ada@new.example.com. Until you open it, you keep logging in with ada@example.com. The link works until ${formatLinkExpiry(pendingChange.expiresAt)}.`,
      );
      // The login stays the same until the link is opened.
      expect(details()[1]).toBe('ada@example.com');
      expect(email.getByLabelText('New email address')).toHaveValue('');
      expect(email.getByLabelText('Current password')).toHaveValue('');
    });

    it.each([
      [
        'a wrong password',
        'Current password',
        problemResponse({
          status: 400,
          code: 'CURRENT_PASSWORD_WRONG',
          errors: [
            { path: 'currentPassword', code: 'custom', message: 'Your current password is wrong' },
          ],
        }),
        'Your current password is wrong',
      ],
      [
        'a taken address',
        'New email address',
        problemResponse({
          status: 409,
          code: 'EMAIL_ALREADY_REGISTERED',
          errors: [
            {
              path: 'newEmail',
              code: 'custom',
              message: 'An account with this email address already exists',
            },
          ],
        }),
        'We’ll email a link to the new address. Your email changes when you open it. An account with this email address already exists',
      ],
      [
        'the current address',
        'New email address',
        problemResponse({
          status: 400,
          code: 'VALIDATION_ERROR',
          errors: [
            { path: 'newEmail', code: 'custom', message: 'This is already your email address' },
          ],
        }),
        'We’ll email a link to the new address. Your email changes when you open it. This is already your email address',
      ],
    ])('shows %s on its field', async (_case, label, response, description) => {
      mockAccountRequest('post', '/account/email-change', () => response.clone());
      logInAs(customer);
      const { user } = await openAccountPage();

      await changeEmail(user, {});

      const field = section('Email address').getByLabelText(label);
      await waitFor(() => {
        expect(field).toHaveAccessibleDescription(description);
      });
      expect(field).toHaveFocus();
      expect(
        section('Email address').queryByRole('group', { name: 'Change waiting for confirmation' }),
      ).not.toBeInTheDocument();
    });

    it('explains when the email cannot be sent', async () => {
      mockAccountRequest('post', '/account/email-change', () => problemResponse({ status: 503 }));
      logInAs(customer);
      const { user } = await openAccountPage();

      await changeEmail(user, {});

      expect(await section('Email address').findByRole('alert')).toHaveTextContent(
        'We couldn’t send the confirmation email right now. Please try again in a few minutes.',
      );
    });

    it('cancels a pending change', async () => {
      const requests = mockAccountRequest('delete', '/account/email-change');
      logInAs(customer);
      mockAccount(accountOf(customer, { pendingEmailChange: pendingChange }));
      const { user } = await openAccountPage();
      const email = section('Email address');
      expect(await axe(document.body)).toHaveNoViolations();

      await user.click(email.getByRole('button', { name: 'Cancel change' }));

      expect(await email.findByRole('status')).toHaveTextContent(
        'Email change cancelled. You keep logging in with ada@example.com.',
      );
      expect(requests.map(({ csrf }) => csrf)).toEqual([MOCK_CSRF_TOKEN]);
      expect(
        email.queryByRole('group', { name: 'Change waiting for confirmation' }),
      ).not.toBeInTheDocument();
    });

    it('says when a change cannot be cancelled', async () => {
      mockAccountRequest('delete', '/account/email-change', () => problemResponse({ status: 500 }));
      logInAs(customer);
      mockAccount(accountOf(customer, { pendingEmailChange: pendingChange }));
      const { user } = await openAccountPage();
      const email = section('Email address');

      await user.click(email.getByRole('button', { name: 'Cancel change' }));

      expect(await email.findByRole('alert')).toHaveTextContent(
        'Something went wrong on our side. Please try again.',
      );
      expect(email.getByRole('group', { name: 'Change waiting for confirmation' })).toBeVisible();
    });
  });

  describe('password', () => {
    it('checks the fields before calling the API', async () => {
      const requests = mockAccountRequest('put', '/account/password');
      logInAs(customer);
      const { user } = await openAccountPage();

      await changePassword(user, { current: '', next: 'short', confirm: 'shorter' });

      const password = section('Password');
      expect(password.getByLabelText('Current password')).toHaveFocus();
      expect(password.getByLabelText('Current password')).toHaveAccessibleDescription(
        'Enter your current password',
      );
      expect(password.getByLabelText('New password')).toHaveAccessibleDescription(
        `At least ${PASSWORD_MIN_LENGTH} characters. Changing it logs you out on your other devices. Password must be at least ${PASSWORD_MIN_LENGTH} characters`,
      );
      expect(password.getByLabelText('Confirm new password')).toHaveAccessibleDescription(
        'The passwords don’t match',
      );
      expect(requests).toHaveLength(0);
      expect(await axe(document.body)).toHaveNoViolations();
    });

    it('asks for the new password twice', async () => {
      const requests = mockAccountRequest('put', '/account/password');
      logInAs(customer);
      const { user } = await openAccountPage();

      await changePassword(user, { confirm: '' });

      const confirm = section('Password').getByLabelText('Confirm new password');
      expect(confirm).toHaveFocus();
      expect(confirm).toHaveAccessibleDescription('Enter the new password again');
      expect(requests).toHaveLength(0);
    });

    it('wants a password different from the current one', async () => {
      logInAs(customer);
      const { user } = await openAccountPage();

      await changePassword(user, { current: 'same password', next: 'same password' });

      expect(section('Password').getByLabelText('New password')).toHaveAccessibleDescription(
        `At least ${PASSWORD_MIN_LENGTH} characters. Changing it logs you out on your other devices. Choose a password different from your current one`,
      );
    });

    it('changes the password and clears the form', async () => {
      const requests = mockAccountRequest('put', '/account/password');
      logInAs(customer);
      const { user } = await openAccountPage();

      await changePassword(user, {});

      const password = section('Password');
      expect(await password.findByRole('status')).toHaveTextContent(
        'Your password is changed. Your other devices are logged out.',
      );
      expect(requests.map(({ body, csrf }) => ({ body, csrf }))).toEqual([
        {
          body: { currentPassword: 'old password', newPassword: 'new password' },
          csrf: MOCK_CSRF_TOKEN,
        },
      ]);
      for (const label of ['Current password', 'New password', 'Confirm new password']) {
        expect(password.getByLabelText(label)).toHaveValue('');
      }
    });

    it('shows a wrong current password on its field', async () => {
      mockAccountRequest('put', '/account/password', () =>
        problemResponse({
          status: 400,
          code: 'CURRENT_PASSWORD_WRONG',
          errors: [
            { path: 'currentPassword', code: 'custom', message: 'Your current password is wrong' },
          ],
        }),
      );
      logInAs(customer);
      const { user } = await openAccountPage();

      await changePassword(user, {});

      const current = section('Password').getByLabelText('Current password');
      await waitFor(() => {
        expect(current).toHaveAccessibleDescription('Your current password is wrong');
      });
      expect(current).toHaveFocus();
      expect(section('Password').getByRole('status')).toBeEmptyDOMElement();
    });

    it('shows a refusal without fields above the form', async () => {
      mockAccountRequest('put', '/account/password', () =>
        problemResponse({ status: 429, code: 'RATE_LIMITED', detail: 'Too many requests.' }),
      );
      logInAs(customer);
      const { user } = await openAccountPage();

      await changePassword(user, {});

      expect(await section('Password').findByRole('alert')).toHaveTextContent('Too many requests.');
    });
  });

  describe('seeded test accounts', () => {
    it('explain why the email address and password stay as they are, but the name can change', async () => {
      logInAs(customer);
      mockAccount(accountOf(customer, { credentialsLocked: true }));
      await openAccountPage();

      for (const [name, what] of [
        ['Email address', 'email address'],
        ['Password', 'password'],
      ] as const) {
        const part = section(name);
        expect(
          part.getByText(
            `This is a shared test account, so its ${what} can’t be changed: everyone uses it to log in. Register an account of your own to try this.`,
          ),
        ).toBeVisible();
        expect(part.queryByRole('textbox')).not.toBeInTheDocument();
        expect(part.queryByLabelText('Current password')).not.toBeInTheDocument();
        expect(part.queryByRole('button')).not.toBeInTheDocument();
      }
      expect(section('Your name').getByLabelText('Name')).toBeEnabled();
      expect(await axe(document.body)).toHaveNoViolations();
    });

    it('show the API’s refusal when the page didn’t know yet', async () => {
      mockAccountRequest('put', '/account/password', () =>
        problemResponse({
          status: 403,
          code: 'ACCOUNT_LOCKED',
          detail:
            "Seeded test accounts can't change their email address or password. Register an account of your own to try this.",
        }),
      );
      logInAs(customer);
      const { user } = await openAccountPage();

      await changePassword(user, {});

      expect(await section('Password').findByRole('alert')).toHaveTextContent(
        "Seeded test accounts can't change their email address or password.",
      );
    });
  });
});
