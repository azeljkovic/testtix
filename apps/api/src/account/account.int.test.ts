import { randomBytes } from 'node:crypto';
import { createServer, type Server } from 'node:net';

import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { PROBLEM_TYPES, ProblemDetailsSchema, SEEDED_ACCOUNTS } from '@testtix/shared';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { AuthSessionSchema } from '../auth/auth.schemas.js';
import { ClockService } from '../clock/clock.service.js';
import { PrismaService } from '../infra/prisma.service.js';
import {
  createTestSession,
  openBrowser,
  type SessionClient,
  sessionClient,
  type TestSession,
} from '../testing/auth.js';
import { createIntegrationApp } from '../testing/integration/integration-app.js';
import { type Email, findEmails, linkIn, waitForEmail } from '../testing/integration/mailpit.js';
import { AccountDetailsSchema } from './account.schemas.js';

const WEB_BASE_URL = 'https://shop.example.test';
const PASSWORD = 'correct horse battery';
const NEW_PASSWORD = 'staple battery horse';
const HOUR = 60 * 60 * 1000;
const CONFIRM_SUBJECT = 'Confirm your new email address';

let app: NestFastifyApplication;
let clock: ClockService;
let prisma: PrismaService;

function uniqueEmail(label: string): string {
  return `${label}-${randomBytes(4).toString('hex')}@example.com`;
}

function problemOf(res: request.Response) {
  expect(res.headers['content-type']).toMatch(/^application\/problem\+json/);
  return ProblemDetailsSchema.parse(res.body);
}

function tokenIn(email: Email): string {
  const token = linkIn(email, `${WEB_BASE_URL}/confirm-email-change?`).searchParams.get('token');
  if (token === null) throw new Error('No token in the email change link');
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

async function logIn(email: string, password: string) {
  const browser = await openBrowser(app);
  const res = await browser.post('/auth/login').send({ email, password });
  return { browser, res };
}

async function details(client: SessionClient) {
  return AccountDetailsSchema.parse((await client.get('/account').expect(200)).body);
}

function confirm(token: string) {
  return openBrowser(app).then((browser) =>
    browser.post('/account/email-change/confirm').send({ token }),
  );
}

/** Asks for an email change to a new address and returns the address and the link's token. */
async function requestChange(account: Account, newEmail = uniqueEmail('new')) {
  await account.client
    .post('/account/email-change', { newEmail, currentPassword: PASSWORD })
    .expect(200);
  return { newEmail, token: tokenIn(await waitForEmail(newEmail, CONFIRM_SUBJECT)) };
}

beforeAll(async () => {
  app = await createIntegrationApp({
    env: { TESTTIX_TEST_MODE: 'true', WEB_BASE_URL, EMAIL_VERIFICATION_TTL_HOURS: '24' },
  });
  clock = app.get(ClockService);
  prisma = app.get(PrismaService);
});

afterEach(async () => {
  await clock.reset();
});

afterAll(async () => {
  await app.close();
});

describe('GET /account', () => {
  it('returns the user, no pending change and unlocked credentials', async () => {
    const { client, email, session } = await newAccount();
    expect(await details(client)).toEqual({
      ...session.user,
      email,
      pendingEmailChange: null,
      credentialsLocked: false,
    });
  });

  it('requires a session', async () => {
    await request(app.getHttpServer()).get('/account').expect(401);
  });
});

describe('PATCH /account', () => {
  it('changes the name, trimmed', async () => {
    const { client } = await newAccount();
    const res = await client.patch('/account', { name: '  Grace Hopper ' }).expect(200);
    expect(AccountDetailsSchema.parse(res.body).name).toBe('Grace Hopper');
    const me = AuthSessionSchema.parse((await client.get('/auth/me').expect(200)).body);
    expect(me.user.name).toBe('Grace Hopper');
  });

  it.each([
    ['an email', { name: 'Ada', email: 'x@example.com' }],
    ['a role', { name: 'Ada', role: 'ADMIN' }],
    ['a blank name', { name: '  ' }],
  ])('rejects %s', async (_case, body) => {
    const { client } = await newAccount();
    const res = await client.patch('/account', body).expect(400);
    expect(problemOf(res).type).toBe(PROBLEM_TYPES.VALIDATION_ERROR);
  });

  it('requires a CSRF token', async () => {
    const { session } = await newAccount();
    const res = await request(app.getHttpServer())
      .patch('/account')
      .set('Cookie', session.cookie)
      .send({ name: 'Ada' })
      .expect(403);
    expect(problemOf(res).type).toBe(PROBLEM_TYPES.CSRF_TOKEN_INVALID);
  });
});

describe('PUT /account/password', () => {
  it('changes the password and ends every other session', async () => {
    const account = await newAccount();
    const other = await logIn(account.email, PASSWORD);
    expect(other.res.status).toBe(200);

    await account.client
      .put('/account/password', { currentPassword: PASSWORD, newPassword: NEW_PASSWORD })
      .expect(204);

    await account.client.get('/auth/me').expect(200);
    await other.browser.agent.get('/auth/me').expect(401);
    expect((await logIn(account.email, PASSWORD)).res.status).toBe(401);
    expect((await logIn(account.email, NEW_PASSWORD)).res.status).toBe(200);

    const notice = await waitForEmail(account.email, 'Your password was changed');
    expect(notice.text).toContain('Hi Ada Lovelace,');
  });

  it('rejects a wrong current password on its field', async () => {
    const account = await newAccount();
    const res = await account.client
      .put('/account/password', { currentPassword: 'not my password', newPassword: NEW_PASSWORD })
      .expect(400);
    expect(problemOf(res)).toMatchObject({
      type: PROBLEM_TYPES.CURRENT_PASSWORD_WRONG,
      errors: [{ path: 'currentPassword', message: 'Your current password is wrong' }],
    });
    expect((await logIn(account.email, PASSWORD)).res.status).toBe(200);
  });

  it.each([
    ['the same password again', { currentPassword: PASSWORD, newPassword: PASSWORD }],
    ['a short new password', { currentPassword: PASSWORD, newPassword: 'short' }],
  ])('rejects %s on newPassword', async (_case, body) => {
    const account = await newAccount();
    const res = await account.client.put('/account/password', body).expect(400);
    expect(problemOf(res)).toMatchObject({
      type: PROBLEM_TYPES.VALIDATION_ERROR,
      errors: [{ path: 'newPassword' }],
    });
  });
});

describe('POST /account/email-change', () => {
  it('emails a link to the new address and keeps the old address until it is opened', async () => {
    await clock.freezeAt(new Date('2026-12-01T10:00:00Z'));
    const account = await newAccount();
    const newEmail = uniqueEmail('new');
    const res = await account.client
      .post('/account/email-change', {
        newEmail: ` ${newEmail.toUpperCase()} `,
        currentPassword: PASSWORD,
      })
      .expect(200);
    expect(AccountDetailsSchema.parse(res.body)).toMatchObject({
      email: account.email,
      pendingEmailChange: { email: newEmail, expiresAt: '2026-12-02T10:00:00.000Z' },
    });
    expect((await details(account.client)).pendingEmailChange).toEqual({
      email: newEmail,
      expiresAt: '2026-12-02T10:00:00.000Z',
    });

    const mail = await waitForEmail(newEmail, CONFIRM_SUBJECT);
    expect(mail.text).toContain(`instead of ${account.email}`);
    expect(mail.text).toContain('The link works for 24 hours.');
    expect(tokenIn(mail)).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect((await logIn(account.email, PASSWORD)).res.status).toBe(200);
    expect((await logIn(newEmail, PASSWORD)).res.status).toBe(401);
  });

  it('rejects a wrong current password', async () => {
    const account = await newAccount();
    const newEmail = uniqueEmail('new');
    const res = await account.client
      .post('/account/email-change', { newEmail, currentPassword: 'wrong password' })
      .expect(400);
    expect(problemOf(res).type).toBe(PROBLEM_TYPES.CURRENT_PASSWORD_WRONG);
    expect(await findEmails(newEmail)).toEqual([]);
  });

  it('rejects the current address', async () => {
    const account = await newAccount();
    const res = await account.client
      .post('/account/email-change', { newEmail: account.email, currentPassword: PASSWORD })
      .expect(400);
    expect(problemOf(res)).toMatchObject({
      type: PROBLEM_TYPES.VALIDATION_ERROR,
      errors: [{ path: 'newEmail', message: 'This is already your email address' }],
    });
  });

  it("rejects another account's address", async () => {
    const account = await newAccount();
    const other = await newAccount();
    const res = await account.client
      .post('/account/email-change', { newEmail: other.email, currentPassword: PASSWORD })
      .expect(409);
    expect(problemOf(res)).toMatchObject({
      type: PROBLEM_TYPES.EMAIL_ALREADY_REGISTERED,
      errors: [{ path: 'newEmail' }],
    });
  });

  it('replaces an earlier request, whose link stops working', async () => {
    const account = await newAccount();
    const first = await requestChange(account);
    const second = await requestChange(account);

    const res = await confirm(first.token);
    expect(res.status).toBe(400);
    expect(problemOf(res).type).toBe(PROBLEM_TYPES.VERIFICATION_TOKEN_INVALID);
    expect((await confirm(second.token)).status).toBe(204);
    expect((await details(account.client)).email).toBe(second.newEmail);
  });
});

describe('DELETE /account/email-change', () => {
  it('cancels the pending change, and its link stops working', async () => {
    const account = await newAccount();
    const { token } = await requestChange(account);
    await account.client.delete('/account/email-change').expect(204);
    expect((await details(account.client)).pendingEmailChange).toBeNull();
    expect((await confirm(token)).status).toBe(400);
    expect((await details(account.client)).email).toBe(account.email);
  });

  it('succeeds without a pending change', async () => {
    const account = await newAccount();
    await account.client.delete('/account/email-change').expect(204);
  });
});

describe('POST /account/email-change/confirm', () => {
  it('changes the email, verified, and tells the old address', async () => {
    await clock.freezeAt(new Date('2026-12-01T10:00:00Z'));
    const account = await newAccount();
    const { newEmail, token } = await requestChange(account);
    await clock.advanceBy(HOUR);

    expect((await confirm(token)).status).toBe(204);

    const me = await details(account.client);
    expect(me).toMatchObject({ email: newEmail, emailVerified: true, pendingEmailChange: null });
    const user = await prisma.user.findUniqueOrThrow({ where: { id: account.session.user.id } });
    expect(user.emailVerifiedAt).toEqual(new Date('2026-12-01T11:00:00Z'));
    expect((await logIn(newEmail, PASSWORD)).res.status).toBe(200);
    expect((await logIn(account.email, PASSWORD)).res.status).toBe(401);

    const notice = await waitForEmail(account.email, 'Your email address was changed');
    expect(notice.text).toContain(`Your TestTix account now uses ${newEmail}.`);
  });

  it('succeeds again for a used link, without changes', async () => {
    const account = await newAccount();
    const { token } = await requestChange(account);
    expect((await confirm(token)).status).toBe(204);
    expect((await confirm(token)).status).toBe(204);
  });

  it('expires the link after EMAIL_VERIFICATION_TTL_HOURS', async () => {
    await clock.freezeAt(new Date('2026-12-01T10:00:00Z'));
    const account = await newAccount();
    const { token } = await requestChange(account);
    await clock.advanceBy(24 * HOUR);

    expect((await details(account.client)).pendingEmailChange).toBeNull();
    const res = await confirm(token);
    expect(res.status).toBe(400);
    expect(problemOf(res).type).toBe(PROBLEM_TYPES.VERIFICATION_TOKEN_EXPIRED);
    expect((await details(account.client)).email).toBe(account.email);
  });

  it('answers 409 when another account took the address in the meantime', async () => {
    const account = await newAccount();
    const { newEmail, token } = await requestChange(account);
    await createTestSession(app, { role: 'CUSTOMER', email: newEmail });

    const res = await confirm(token);
    expect(res.status).toBe(409);
    expect(problemOf(res)).toMatchObject({
      type: PROBLEM_TYPES.EMAIL_ALREADY_REGISTERED,
      errors: [],
    });
    expect((await details(account.client)).email).toBe(account.email);
  });

  it("verifies an unverified user's new address and ends the old verification link", async () => {
    const account = await newAccount({ emailVerified: false });
    const browser = await openBrowser(app);
    // A verification link for the old address.
    await account.client.post('/auth/verify-email/resend').expect(204);
    const verifyMail = await waitForEmail(account.email, 'Verify your email address');
    const verifyToken = linkIn(verifyMail, `${WEB_BASE_URL}/verify-email?`).searchParams.get(
      'token',
    );

    const { token } = await requestChange(account);
    expect((await confirm(token)).status).toBe(204);
    expect((await details(account.client)).emailVerified).toBe(true);

    const res = await browser.post('/auth/verify-email').send({ token: verifyToken }).expect(400);
    expect(problemOf(res).type).toBe(PROBLEM_TYPES.VERIFICATION_TOKEN_INVALID);
  });

  it.each([
    ['an unknown token', randomBytes(32).toString('base64url')],
    ['a malformed token', 'not-a-token'],
  ])('rejects %s', async (_case, token) => {
    const res = await confirm(token);
    expect(res.status).toBe(400);
    expect(problemOf(res).type).toBe(PROBLEM_TYPES.VERIFICATION_TOKEN_INVALID);
  });
});

describe('seeded accounts', () => {
  const customer = SEEDED_ACCOUNTS.find((account) => account.role === 'CUSTOMER');
  if (customer === undefined) throw new Error('No seeded customer');
  let client: SessionClient;

  beforeAll(async () => {
    await request(app.getHttpServer()).post('/__test/reset').expect(200);
    const { browser, res } = await logIn(customer.email, customer.password);
    expect(res.status).toBe(200);
    client = {
      get: (path) => browser.agent.get(path),
      post: (path, body) => browser.post(path).send(body),
      patch: (path, body) =>
        browser.agent.patch(path).set('X-CSRF-Token', browser.csrfToken).send(body),
      put: (path, body) =>
        browser.agent.put(path).set('X-CSRF-Token', browser.csrfToken).send(body),
      delete: (path) => browser.agent.delete(path).set('X-CSRF-Token', browser.csrfToken),
    };
  });

  it('report locked credentials', async () => {
    expect((await details(client)).credentialsLocked).toBe(true);
  });

  it("can't change the password", async () => {
    const res = await client
      .put('/account/password', { currentPassword: customer.password, newPassword: NEW_PASSWORD })
      .expect(403);
    expect(problemOf(res).type).toBe(PROBLEM_TYPES.ACCOUNT_LOCKED);
  });

  it("can't change the email address", async () => {
    const res = await client
      .post('/account/email-change', {
        newEmail: uniqueEmail('seeded'),
        currentPassword: customer.password,
      })
      .expect(403);
    expect(problemOf(res).type).toBe(PROBLEM_TYPES.ACCOUNT_LOCKED);
  });

  it('can change the name', async () => {
    await client.patch('/account', { name: 'Casey Renamed' }).expect(200);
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

  it('answers 503 to an email change and leaves nothing pending', async () => {
    const session = await createTestSession(brokenApp, { role: 'CUSTOMER', password: PASSWORD });
    const client = sessionClient(brokenApp, session);
    await client
      .post('/account/email-change', { newEmail: uniqueEmail('nosmtp'), currentPassword: PASSWORD })
      .expect(503);
    const res = await client.get('/account').expect(200);
    expect(AccountDetailsSchema.parse(res.body).pendingEmailChange).toBeNull();
  });

  it('still changes the password when the notice cannot be sent', async () => {
    const session = await createTestSession(brokenApp, { role: 'CUSTOMER', password: PASSWORD });
    await sessionClient(brokenApp, session)
      .put('/account/password', { currentPassword: PASSWORD, newPassword: NEW_PASSWORD })
      .expect(204);
  });
});
