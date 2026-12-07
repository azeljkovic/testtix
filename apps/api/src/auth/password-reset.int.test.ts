import { randomBytes } from 'node:crypto';
import { createServer, type Server } from 'node:net';

import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import {
  PROBLEM_TYPES,
  ProblemDetailsSchema,
  SEEDED_ACCOUNTS,
  SESSION_COOKIE,
} from '@testtix/shared';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { AccountDetailsSchema } from '../account/account.schemas.js';
import { ClockService } from '../clock/clock.service.js';
import { PrismaService } from '../infra/prisma.service.js';
import { uuidv7 } from '../infra/uuid.js';
import { LOCKED_PASSWORD_HASH } from '../test-api/scenarios/scenario-data.js';
import {
  createTestSession,
  openBrowser,
  type SessionClient,
  sessionClient,
  setCookieOf,
  type TestSession,
} from '../testing/auth.js';
import { createIntegrationApp } from '../testing/integration/integration-app.js';
import {
  type Email,
  findEmails,
  getEmail,
  linkIn,
  waitForEmail,
} from '../testing/integration/mailpit.js';
import { PasswordResetService } from './password-reset.service.js';
import { hashToken } from './tokens.js';

const WEB_BASE_URL = 'https://shop.example.test';
const PASSWORD = 'correct horse battery';
const NEW_PASSWORD = 'staple battery horse';
const MINUTE = 60 * 1000;
const RESET_SUBJECT = 'Reset your password';
const UNAVAILABLE_SUBJECT = "Your password can't be reset";
const CHANGED_SUBJECT = 'Your password was changed';

let app: NestFastifyApplication;
let clock: ClockService;
let prisma: PrismaService;
let resets: PasswordResetService;

function uniqueEmail(label: string): string {
  return `${label}-${randomBytes(4).toString('hex')}@example.com`;
}

function problemOf(res: request.Response) {
  expect(res.headers['content-type']).toMatch(/^application\/problem\+json/);
  return ProblemDetailsSchema.parse(res.body);
}

function tokenIn(email: Email): string {
  const token = linkIn(email, `${WEB_BASE_URL}/reset-password?`).searchParams.get('token');
  if (token === null) throw new Error('No token in the reset link');
  return token;
}

interface Account {
  session: TestSession;
  client: SessionClient;
  email: string;
}

/** A user with a known password, logged in. */
async function newAccount(options: { emailVerified?: boolean } = {}): Promise<Account> {
  const email = uniqueEmail('user');
  const session = await createTestSession(app, {
    role: 'CUSTOMER',
    email,
    name: 'Ada Lovelace',
    password: PASSWORD,
    ...options,
  });
  return { session, client: sessionClient(app, session), email };
}

async function logIn(email: string, password: string, target = app) {
  const browser = await openBrowser(target);
  const res = await browser.post('/auth/login').send({ email, password });
  return { browser, res };
}

async function requestReset(email: string, target = app) {
  const browser = await openBrowser(target);
  return browser.post('/auth/password-reset').send({ email });
}

async function resetPassword(token: string, newPassword = NEW_PASSWORD, target = app) {
  const browser = await openBrowser(target);
  return browser.post('/auth/password-reset/confirm').send({ token, newPassword });
}

/** Asks for a reset link for `email` and returns the link's token. */
async function resetToken(email: string, excluding: readonly Email[] = []): Promise<string> {
  expect((await requestReset(email)).status).toBe(202);
  return tokenIn(await waitForEmail(email, RESET_SUBJECT, { excluding }));
}

async function tokenRows(userId: string) {
  return prisma.passwordResetToken.findMany({ where: { userId } });
}

beforeAll(async () => {
  app = await createIntegrationApp({
    env: { TESTTIX_TEST_MODE: 'true', WEB_BASE_URL, PASSWORD_RESET_TTL_MINUTES: '60' },
  });
  clock = app.get(ClockService);
  prisma = app.get(PrismaService);
  resets = app.get(PasswordResetService);
});

afterEach(async () => {
  await clock.reset();
});

afterAll(async () => {
  await app.close();
});

describe('POST /auth/password-reset', () => {
  it('emails a one-hour link to the account and answers 202 with no body', async () => {
    await clock.freezeAt(new Date('2026-12-01T10:00:00Z'));
    const account = await newAccount();
    const res = await requestReset(account.email);
    expect(res.status).toBe(202);
    expect(res.text).toBe('');

    const email = await waitForEmail(account.email, RESET_SUBJECT);
    expect(email.text).toContain('Hi Ada Lovelace,');
    expect(email.text).toContain('The link works once, for 1 hour.');
    const [row] = await tokenRows(account.session.user.id);
    expect(row?.expiresAt).toEqual(new Date('2026-12-01T11:00:00Z'));
    expect(row?.usedAt).toBeNull();
    // The token is stored only as its hash.
    expect(row?.tokenHash).not.toContain(tokenIn(email));
  });

  it('matches the address case-insensitively', async () => {
    const account = await newAccount();
    expect((await requestReset(` ${account.email.toUpperCase()} `)).status).toBe(202);
    await waitForEmail(account.email, RESET_SUBJECT);
  });

  it('answers the same for an unknown address and sends nothing', async () => {
    const email = uniqueEmail('nobody');
    const res = await requestReset(email);
    expect(res.status).toBe(202);
    expect(res.text).toBe('');
    await resets.idle();
    expect(await findEmails(email)).toEqual([]);
  });

  it('sends nothing to an account nobody can log in as (a scenario buyer)', async () => {
    const now = await clock.now();
    const email = uniqueEmail('buyer');
    const user = await prisma.user.create({
      data: {
        id: uuidv7(now),
        email,
        name: 'Scenario Buyer',
        passwordHash: LOCKED_PASSWORD_HASH,
        createdAt: now,
        updatedAt: now,
      },
    });
    expect((await requestReset(email)).status).toBe(202);
    await resets.idle();
    expect(await findEmails(email)).toEqual([]);
    expect(await tokenRows(user.id)).toEqual([]);
  });

  it('replaces an earlier link, which stops working', async () => {
    const account = await newAccount();
    const first = await resetToken(account.email);
    const firstEmail = await waitForEmail(account.email, RESET_SUBJECT);
    const second = await resetToken(account.email, [firstEmail]);
    expect(second).not.toBe(first);
    expect(await tokenRows(account.session.user.id)).toHaveLength(1);

    const res = await resetPassword(first);
    expect(res.status).toBe(400);
    expect(problemOf(res).type).toBe(PROBLEM_TYPES.VERIFICATION_TOKEN_INVALID);
    expect((await resetPassword(second)).status).toBe(204);
  });

  it('changes nothing for the account until the link is used', async () => {
    const account = await newAccount();
    await resetToken(account.email);
    await account.client.get('/auth/me').expect(200);
    expect((await logIn(account.email, PASSWORD)).res.status).toBe(200);
  });

  it.each([
    ['an invalid email', { email: 'not-an-email' }],
    ['an unknown field', { email: 'a@example.com', password: 'x' }],
  ])('rejects %s', async (_case, body) => {
    const browser = await openBrowser(app);
    const res = await browser.post('/auth/password-reset').send(body).expect(400);
    expect(problemOf(res).type).toBe(PROBLEM_TYPES.VALIDATION_ERROR);
  });

  it('requires a CSRF token', async () => {
    await request(app.getHttpServer())
      .post('/auth/password-reset')
      .send({ email: uniqueEmail('csrf') })
      .expect(403);
  });
});

describe('POST /auth/password-reset/confirm', () => {
  it('sets the password, ends every session and tells the user', async () => {
    const account = await newAccount();
    const other = await logIn(account.email, PASSWORD);
    const token = await resetToken(account.email);

    const res = await resetPassword(token);
    expect(res.status).toBe(204);
    expect(setCookieOf(res, SESSION_COOKIE)?.value).toBe('');

    await account.client.get('/auth/me').expect(401);
    await other.browser.agent.get('/auth/me').expect(401);
    expect((await logIn(account.email, PASSWORD)).res.status).toBe(401);
    expect((await logIn(account.email, NEW_PASSWORD)).res.status).toBe(200);

    const notice = await waitForEmail(account.email, CHANGED_SUBJECT);
    expect(notice.text).toContain('reset with a link sent to this address');
    const [row] = await tokenRows(account.session.user.id);
    expect(row?.usedAt).not.toBeNull();
  });

  it('logs out the browser that sends it too', async () => {
    const account = await newAccount();
    const token = await resetToken(account.email);
    const { browser } = await logIn(account.email, PASSWORD);
    await browser.post('/auth/password-reset/confirm').send({ token, newPassword: NEW_PASSWORD });
    await browser.agent.get('/auth/me').expect(401);
  });

  it('works once', async () => {
    const account = await newAccount();
    const token = await resetToken(account.email);
    expect((await resetPassword(token)).status).toBe(204);

    const again = await resetPassword(token, 'yet another password');
    expect(again.status).toBe(400);
    expect(problemOf(again).type).toBe(PROBLEM_TYPES.VERIFICATION_TOKEN_INVALID);
    expect((await logIn(account.email, NEW_PASSWORD)).res.status).toBe(200);
  });

  it('lets only one of two concurrent uses of a link through', async () => {
    const account = await newAccount();
    const token = await resetToken(account.email);
    const [first, second] = await Promise.all([
      resetPassword(token, 'first new password'),
      resetPassword(token, 'second new password'),
    ]);
    expect([first.status, second.status].sort()).toEqual([204, 400]);
    const winner = first.status === 204 ? 'first new password' : 'second new password';
    expect((await logIn(account.email, winner)).res.status).toBe(200);
  });

  it('expires the link after PASSWORD_RESET_TTL_MINUTES', async () => {
    await clock.freezeAt(new Date('2026-12-01T10:00:00Z'));
    const account = await newAccount();
    const token = await resetToken(account.email);
    await clock.advanceBy(60 * MINUTE);

    const res = await resetPassword(token);
    expect(res.status).toBe(400);
    expect(problemOf(res).type).toBe(PROBLEM_TYPES.VERIFICATION_TOKEN_EXPIRED);
    expect((await logIn(account.email, PASSWORD)).res.status).toBe(200);
  });

  it('still works a moment before it expires', async () => {
    await clock.freezeAt(new Date('2026-12-01T10:00:00Z'));
    const account = await newAccount();
    const token = await resetToken(account.email);
    await clock.advanceBy(60 * MINUTE - 1);
    expect((await resetPassword(token)).status).toBe(204);
  });

  it('verifies an unverified address and ends its verification link', async () => {
    const account = await newAccount({ emailVerified: false });
    await account.client.post('/auth/verify-email/resend').expect(204);
    const verification = await waitForEmail(account.email, 'Verify your email address');
    const verifyToken = linkIn(verification, `${WEB_BASE_URL}/verify-email?`).searchParams.get(
      'token',
    );

    expect((await resetPassword(await resetToken(account.email))).status).toBe(204);
    const { browser } = await logIn(account.email, NEW_PASSWORD);
    const me = await browser.agent.get('/auth/me').expect(200);
    expect((me.body as { user: { emailVerified: boolean } }).user.emailVerified).toBe(true);
    const verify = await browser.post('/auth/verify-email').send({ token: verifyToken });
    expect(problemOf(verify).type).toBe(PROBLEM_TYPES.VERIFICATION_TOKEN_INVALID);
  });

  it('keeps the first verification time of a verified address', async () => {
    const account = await newAccount();
    const before = await prisma.user.findUniqueOrThrow({ where: { id: account.session.user.id } });
    await clock.advanceBy(MINUTE);
    expect((await resetPassword(await resetToken(account.email))).status).toBe(204);
    const after = await prisma.user.findUniqueOrThrow({ where: { id: account.session.user.id } });
    expect(after.emailVerifiedAt).toEqual(before.emailVerifiedAt);
  });

  it('cancels a pending email change', async () => {
    const account = await newAccount();
    const newEmail = uniqueEmail('new');
    await account.client
      .post('/account/email-change', { newEmail, currentPassword: PASSWORD })
      .expect(200);
    const change = await waitForEmail(newEmail, 'Confirm your new email address');
    const changeToken = linkIn(change, `${WEB_BASE_URL}/confirm-email-change?`).searchParams.get(
      'token',
    );

    expect((await resetPassword(await resetToken(account.email))).status).toBe(204);
    const { browser } = await logIn(account.email, NEW_PASSWORD);
    const details = AccountDetailsSchema.parse((await browser.agent.get('/account')).body);
    expect(details.pendingEmailChange).toBeNull();
    const confirm = await browser
      .post('/account/email-change/confirm')
      .send({ token: changeToken });
    expect(problemOf(confirm).type).toBe(PROBLEM_TYPES.VERIFICATION_TOKEN_INVALID);
  });

  it.each([
    ['an unknown token', 'A'.repeat(43)],
    ['a malformed token', 'not a token'],
  ])('rejects %s', async (_case, token) => {
    const res = await resetPassword(token);
    expect(res.status).toBe(400);
    expect(problemOf(res).type).toBe(PROBLEM_TYPES.VERIFICATION_TOKEN_INVALID);
  });

  it.each([
    ['a short password', 'short'],
    ['a long password', 'p'.repeat(129)],
  ])('rejects %s on newPassword and keeps the link', async (_case, newPassword) => {
    const account = await newAccount();
    const token = await resetToken(account.email);
    const res = await resetPassword(token, newPassword);
    expect(res.status).toBe(400);
    expect(problemOf(res)).toMatchObject({
      type: PROBLEM_TYPES.VALIDATION_ERROR,
      errors: [{ path: 'newPassword' }],
    });
    expect((await resetPassword(token)).status).toBe(204);
  });

  it('requires a CSRF token', async () => {
    await request(app.getHttpServer())
      .post('/auth/password-reset/confirm')
      .send({ token: 'A'.repeat(43), newPassword: NEW_PASSWORD })
      .expect(403);
  });
});

describe('seeded accounts', () => {
  const customer = SEEDED_ACCOUNTS.find((account) => account.role === 'CUSTOMER');
  if (customer === undefined) throw new Error('No seeded customer');

  beforeAll(async () => {
    await request(app.getHttpServer()).post('/__test/reset').expect(200);
  });

  it('get an email explaining why, and no link', async () => {
    const before = await Promise.all(
      (await findEmails(customer.email, UNAVAILABLE_SUBJECT)).map(getEmail),
    );
    const res = await requestReset(customer.email);
    expect(res.status).toBe(202);
    expect(res.text).toBe('');

    const email = await waitForEmail(customer.email, UNAVAILABLE_SUBJECT, {
      excluding: before,
    });
    expect(email.text).toContain(`${WEB_BASE_URL}/login`);
    expect(email.text).not.toContain('reset-password');
    expect(await prisma.passwordResetToken.count()).toBe(0);
    expect((await logIn(customer.email, customer.password)).res.status).toBe(200);
  });
});

describe('rate limit', () => {
  let limitedApp: NestFastifyApplication;

  beforeAll(async () => {
    limitedApp = await createIntegrationApp({
      env: {
        TESTTIX_TEST_MODE: 'true',
        RATE_LIMIT_ENABLED: 'true',
        RATE_LIMIT_PASSWORD_RESET: '2/1m',
      },
    });
  });

  afterAll(async () => {
    await limitedApp.close();
  });

  it('limits reset emails per client, whatever the address', async () => {
    for (const label of ['one', 'two']) {
      expect((await requestReset(uniqueEmail(label), limitedApp)).status).toBe(202);
    }
    const res = await requestReset(uniqueEmail('three'), limitedApp);
    expect(res.status).toBe(429);
    expect(problemOf(res).type).toBe(PROBLEM_TYPES.RATE_LIMITED);
    // Setting a password with a link is a different group.
    expect((await resetPassword('A'.repeat(43), NEW_PASSWORD, limitedApp)).status).toBe(400);
  });
});

describe('when the SMTP server is unreachable', () => {
  let brokenApp: NestFastifyApplication;

  beforeAll(async () => {
    // Bind a port, then close it: nothing listens there, so connections are refused at once.
    const server: Server = createServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    const closedPort = typeof address === 'object' && address !== null ? address.port : 0;
    await new Promise((resolve) => server.close(resolve));
    brokenApp = await createIntegrationApp({
      env: { TESTTIX_TEST_MODE: 'true', SMTP_URL: `smtp://127.0.0.1:${String(closedPort)}` },
    });
  });

  afterAll(async () => {
    await brokenApp.close();
  });

  it('still answers 202, and the email failure stays on the server', async () => {
    const session = await createTestSession(brokenApp, { role: 'CUSTOMER', password: PASSWORD });
    const res = await requestReset(session.user.email, brokenApp);
    expect(res.status).toBe(202);
    await brokenApp.get(PasswordResetService).idle();
    expect(await tokenRows(session.user.id)).toHaveLength(1);
  });

  it('still sets the password when the notice cannot be sent', async () => {
    const session = await createTestSession(brokenApp, { role: 'CUSTOMER', password: PASSWORD });
    await requestReset(session.user.email, brokenApp);
    // No email arrives with the link, so give the stored request a token the test knows.
    const token = 'B'.repeat(43);
    await prisma.passwordResetToken.update({
      where: { userId: session.user.id },
      data: { tokenHash: hashToken(token) },
    });
    expect((await resetPassword(token, NEW_PASSWORD, brokenApp)).status).toBe(204);
    expect((await logIn(session.user.email, NEW_PASSWORD, brokenApp)).res.status).toBe(200);
  });
});
