import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { MailRenderer } from './mail-templates.js';

const DATA = {
  name: 'Ada',
  verifyUrl: 'https://shop.example.com/verify-email?token=abc&x=1',
  expiresIn: '24 hours',
};

describe('MailRenderer (real templates)', () => {
  const renderer = new MailRenderer();

  it('renders the verification email with a subject, an HTML part and a text part', () => {
    const mail = renderer.render('verify-email', DATA);
    expect(mail.subject).toBe('Verify your email address');
    expect(mail.html).toMatch(/^<!doctype html>/);
    expect(mail.html).toContain('<title>Verify your email address</title>');
    expect(mail.html).toContain('Hi Ada,');
    expect(mail.html).toContain(
      'href="https://shop.example.com/verify-email?token&#x3D;abc&amp;x&#x3D;1"',
    );
    expect(mail.text).toContain('Hi Ada,');
    expect(mail.text).toContain('\nhttps://shop.example.com/verify-email?token=abc&x=1\n');
    expect(mail.text).toContain('The link works for 24 hours.');
    // Both parts get the shared layout's footer.
    expect(mail.html).toContain('No real tickets are sold.');
    expect(mail.text).toMatch(/\n--\nTestTix is a sample ticket shop .+\n$/);
  });

  it('escapes values in the HTML part only', () => {
    const mail = renderer.render('verify-email', { ...DATA, name: '<b>Bobby</b> & "Co"' });
    expect(mail.html).toContain('Hi &lt;b&gt;Bobby&lt;/b&gt; &amp; &quot;Co&quot;,');
    expect(mail.html).not.toContain('<b>Bobby</b>');
    expect(mail.text).toContain('Hi <b>Bobby</b> & "Co",');
  });

  it('throws when a variable is missing instead of rendering it empty', () => {
    const data = { name: 'Ada', expiresIn: '24 hours' } as unknown as typeof DATA;
    expect(() => renderer.render('verify-email', data)).toThrow(/verifyUrl/);
  });
});

describe('MailRenderer: order-confirmed', () => {
  const renderer = new MailRenderer();
  const data = {
    name: 'Ada',
    orderId: '019ac6b2-0000-7000-8000-0000000000aa',
    orderUrl: 'https://shop.example.com/orders/019ac6b2-0000-7000-8000-0000000000aa',
    eventTitle: 'Night Owls <Live>',
    eventTime: 'Wednesday, March 10, 2027 at 8:00 PM EST',
    venue: 'Riverside Hall, 12 River Road, Springfield',
    total: '$115.00',
    tickets: [
      {
        place: 'Stalls · Row A · Seat 1',
        price: '$45.00',
        code: 'code-one',
        qrCid: 'qr-1@testtix',
      },
      {
        place: 'General admission – Floor',
        price: '$25.00',
        code: 'code-two',
        qrCid: 'qr-2@testtix',
      },
    ],
  };

  it('names the event in the subject', () => {
    expect(renderer.render('order-confirmed', data).subject).toBe(
      'Your tickets for Night Owls <Live>',
    );
  });

  it('shows every ticket with its inline QR image, place, price and code', () => {
    const { html, text } = renderer.render('order-confirmed', data);
    expect(html).toContain('<title>Your tickets for Night Owls &lt;Live&gt;</title>');
    expect(html).toContain('<strong>Night Owls &lt;Live&gt;</strong>');
    for (const ticket of data.tickets) {
      expect(html).toContain(`src="cid:${ticket.qrCid}"`);
      expect(html).toContain(`alt="QR code for ticket ${ticket.code}"`);
      expect(html).toContain(ticket.place);
      expect(text).toContain(`- ${ticket.place} (${ticket.price})\n  Ticket code: ${ticket.code}`);
    }
    expect(html).toContain('Total: $115.00');
    expect(text).toContain('Total: $115.00');
    expect(text).toContain(`Order: ${data.orderId}`);
    expect(text).toContain(`View your order: ${data.orderUrl}`);
    expect(text).toContain('Night Owls <Live>');
  });
});

describe('MailRenderer (template files)', () => {
  let dir: string | undefined;

  afterEach(() => {
    if (dir !== undefined) rmSync(dir, { recursive: true });
    dir = undefined;
  });

  function templates(files: Record<string, string>): string {
    dir = mkdtempSync(join(tmpdir(), 'testtix-mail-'));
    for (const [name, source] of Object.entries(files)) writeFileSync(join(dir, name), source);
    return dir;
  }

  const VALID = {
    'layout.html.hbs': '<html>{{{body}}}</html>',
    'layout.text.hbs': '{{body}}',
    'verify-email.html.hbs': '<p>{{name}}</p>',
    'verify-email.text.hbs': '{{name}}',
  };

  it('fails at construction when a template file is missing', () => {
    const { 'verify-email.text.hbs': _omitted, ...rest } = VALID;
    expect(() => new MailRenderer(templates(rest))).toThrow(/verify-email\.text\.hbs/);
  });

  it('fails at construction when a template has a syntax error', () => {
    expect(
      () =>
        new MailRenderer(templates({ ...VALID, 'verify-email.html.hbs': '<p>{{#if name}}</p>' })),
    ).toThrow();
  });
});

describe('MailRenderer: account emails', () => {
  const renderer = new MailRenderer();

  it('renders the email change link with the current address', () => {
    const mail = renderer.render('confirm-email-change', {
      name: 'Ada',
      currentEmail: 'ada@example.com',
      confirmUrl: 'https://shop.example.com/confirm-email-change?token=abc',
      expiresIn: '24 hours',
    });
    expect(mail.subject).toBe('Confirm your new email address');
    expect(mail.text).toContain('instead of ada@example.com');
    expect(mail.text).toContain('\nhttps://shop.example.com/confirm-email-change?token=abc\n');
    expect(mail.html).toContain(
      'href="https://shop.example.com/confirm-email-change?token&#x3D;abc"',
    );
  });

  it('renders the notices', () => {
    expect(
      renderer.render('email-changed', { name: 'Ada', newEmail: 'new@example.com' }).text,
    ).toContain('Your TestTix account now uses new@example.com.');
    const password = renderer.render('password-changed', { name: 'Ada', byResetLink: false });
    expect(password.subject).toBe('Your password was changed');
    expect(password.html).toContain('Hi Ada,');
    expect(password.text).toContain('Every other browser');
    const reset = renderer.render('password-changed', { name: 'Ada', byResetLink: true });
    expect(reset.text).toContain('reset with a link sent to this address. Every browser');
    expect(reset.text).not.toContain('Every other browser');
  });

  it('renders the password-reset link', () => {
    const mail = renderer.render('reset-password', {
      name: 'Ada',
      resetUrl: 'https://shop.example.com/reset-password?token=abc',
      expiresIn: '1 hour',
    });
    expect(mail.subject).toBe('Reset your password');
    expect(mail.text).toContain('\nhttps://shop.example.com/reset-password?token=abc\n');
    expect(mail.text).toContain('The link works once, for 1 hour.');
    expect(mail.html).toContain('href="https://shop.example.com/reset-password?token&#x3D;abc"');
  });

  it('explains why a seeded account gets no reset link', () => {
    const mail = renderer.render('password-reset-unavailable', {
      name: 'Ada',
      loginUrl: 'https://shop.example.com/login',
    });
    expect(mail.subject).toBe("Your password can't be reset");
    expect(mail.text).toContain('seeded test accounts');
    expect(mail.text).toContain('\nhttps://shop.example.com/login\n');
    expect(mail.text).not.toContain('reset-password?token');
  });
});
