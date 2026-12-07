import {
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import type {
  ChangePasswordRequest,
  RequestEmailChangeRequest,
  UpdateAccountRequest,
} from '@testtix/shared';

import { emailAlreadyRegistered } from '../auth/auth.service.js';
import { formatHours } from '../auth/email-verification.service.js';
import { PasswordService } from '../auth/password.service.js';
import type { AuthenticatedSession } from '../auth/session.service.js';
import { hashToken, newToken, TOKEN_PATTERN } from '../auth/tokens.js';
import { ClockService } from '../clock/clock.service.js';
import { APP_CONFIG } from '../config/config.module.js';
import type { AppConfig } from '../config/config.schema.js';
import { ProblemException, validationFailed } from '../errors/problem.exception.js';
import type { User } from '../generated/prisma/client.js';
import { isUniqueViolation } from '../infra/prisma-errors.js';
import { PrismaService } from '../infra/prisma.service.js';
import { uuidv7 } from '../infra/uuid.js';
import { describeError } from '../logging/describe-error.js';
import type { MailTemplateData } from '../mail/mail-templates.js';
import { MailService } from '../mail/mail.service.js';
import { type AccountDetails, toAccountDetails } from './account.schemas.js';
import { isSeededUser } from './locked-accounts.js';

/** Path of the web app's email-change landing page; the link adds `?token=…`. */
export const CONFIRM_EMAIL_CHANGE_PATH = '/confirm-email-change';

const HOUR_MS = 60 * 60 * 1000;

/**
 * Changes to the logged-in user's own account (C7.1): name, password and email address.
 *
 * An email change is a request (`email_change_requests`, at most one per user) until the link
 * sent to the new address is opened; the old address stays the login until then. Link expiry
 * uses `EMAIL_VERIFICATION_TTL_HOURS`, measured with `ClockService`. Password and email changes
 * need the current password, and seeded accounts can't make them (`isSeededUser()`).
 */
@Injectable()
export class AccountService {
  private readonly logger = new Logger(AccountService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: ClockService,
    private readonly passwords: PasswordService,
    private readonly mail: MailService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async details(user: User): Promise<AccountDetails> {
    const now = await this.clock.now();
    const pending = await this.prisma.emailChangeRequest.findFirst({
      where: { userId: user.id, usedAt: null, expiresAt: { gt: now } },
    });
    return toAccountDetails(user, pending, isSeededUser(user.id));
  }

  async update(user: User, input: UpdateAccountRequest): Promise<AccountDetails> {
    const now = await this.clock.now();
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: { name: input.name, updatedAt: now },
    });
    return this.details(updated);
  }

  /**
   * Sets a new password and ends every other session of the user; the one making the change
   * stays logged in. Then emails the user a notice (best effort).
   */
  async changePassword(session: AuthenticatedSession, input: ChangePasswordRequest): Promise<void> {
    const { user } = session;
    assertCredentialsUnlocked(user);
    await this.checkCurrentPassword(user, input.currentPassword);
    const passwordHash = await this.passwords.hash(input.newPassword);
    const now = await this.clock.now();
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: user.id }, data: { passwordHash, updatedAt: now } }),
      this.prisma.session.deleteMany({
        where: { userId: user.id, id: { not: session.sessionId } },
      }),
    ]);
    await this.sendNotice(user.id, user.email, 'password-changed', { name: user.name });
  }

  /**
   * Starts an email change: replaces any earlier request and emails a confirmation link to the
   * new address. Nothing changes for logging in until the link is opened.
   */
  async requestEmailChange(user: User, input: RequestEmailChangeRequest): Promise<AccountDetails> {
    assertCredentialsUnlocked(user);
    if (input.newEmail === user.email) {
      throw validationFailed([
        { path: 'newEmail', code: 'custom', message: 'This is already your email address' },
      ]);
    }
    await this.checkCurrentPassword(user, input.currentPassword);
    // Checked here so the user hears about it now; confirming checks again (the unique index).
    const taken = await this.prisma.user.findUnique({
      where: { email: input.newEmail },
      select: { id: true },
    });
    if (taken !== null) throw emailAlreadyRegistered('newEmail');

    const now = await this.clock.now();
    const token = newToken();
    const fields = {
      newEmail: input.newEmail,
      tokenHash: hashToken(token),
      expiresAt: new Date(now.getTime() + this.config.emailVerificationTtlMs),
      usedAt: null,
      updatedAt: now,
    };
    // One statement (INSERT … ON CONFLICT), so concurrent requests can't collide on `user_id`.
    const request = await this.prisma.emailChangeRequest.upsert({
      where: { userId: user.id },
      create: { id: uuidv7(now), userId: user.id, createdAt: now, ...fields },
      update: fields,
    });

    const url = new URL(`${this.config.webBaseUrl}${CONFIRM_EMAIL_CHANGE_PATH}`);
    url.searchParams.set('token', token);
    try {
      await this.mail.send({
        to: { name: user.name, address: input.newEmail },
        template: 'confirm-email-change',
        data: {
          name: user.name,
          currentEmail: user.email,
          confirmUrl: url.toString(),
          expiresIn: formatHours(this.config.emailVerificationTtlMs / HOUR_MS),
        },
      });
    } catch (err) {
      this.logger.error(`Email change link for user ${user.id} not sent: ${describeError(err)}`);
      // Nobody has the link, so the request isn't pending (unless a newer one replaced it).
      await this.prisma.emailChangeRequest.deleteMany({
        where: { id: request.id, tokenHash: fields.tokenHash },
      });
      throw new ServiceUnavailableException(
        'The confirmation email could not be sent. Try again later.',
      );
    }
    return toAccountDetails(user, request, false);
  }

  /** Withdraws the pending email change, if any: its link stops working. */
  async cancelEmailChange(user: User): Promise<void> {
    await this.prisma.emailChangeRequest.deleteMany({ where: { userId: user.id, usedAt: null } });
  }

  /**
   * Opens an email-change link: the account's email becomes the new (now verified) address, and
   * the old address gets a notice (best effort). Using a link again succeeds without changes,
   * until a newer request replaces it. 400 `verification-token-invalid` for unknown, replaced or
   * cancelled links, 400 `verification-token-expired` past expiry, 409 `email-already-registered`
   * when another account took the address in the meantime.
   */
  async confirmEmailChange(token: string): Promise<void> {
    if (!TOKEN_PATTERN.test(token)) throw invalidLink();
    const tokenHash = hashToken(token);
    const request = await this.prisma.emailChangeRequest.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    if (request === null) throw invalidLink();
    if (request.usedAt !== null) return;

    const now = await this.clock.now();
    if (request.expiresAt.getTime() <= now.getTime()) {
      throw new ProblemException(
        'VERIFICATION_TOKEN_EXPIRED',
        HttpStatus.BAD_REQUEST,
        'Email change link expired',
        'This link has expired. Log in and change your email address again.',
      );
    }

    let changed: boolean;
    try {
      changed = await this.prisma.$transaction(async (tx) => {
        // Matching on the hash: a newer request or a cancellation in the meantime wins.
        const { count } = await tx.emailChangeRequest.updateMany({
          where: { id: request.id, tokenHash, usedAt: null },
          data: { usedAt: now },
        });
        if (count === 0) {
          // A second click that raced the first one succeeds without changes.
          const current = await tx.emailChangeRequest.findUnique({ where: { tokenHash } });
          if (current !== null && current.usedAt !== null) return false;
          throw invalidLink();
        }
        await tx.user.update({
          where: { id: request.userId },
          data: { email: request.newEmail, emailVerifiedAt: now, updatedAt: now },
        });
        // A verification link sent to the old address must not verify the new one.
        await tx.emailVerificationToken.deleteMany({ where: { userId: request.userId } });
        return true;
      });
    } catch (err) {
      // The unique index decides: someone registered (or switched to) the address meanwhile.
      if (isUniqueViolation(err)) throw emailAlreadyRegistered(null);
      throw err;
    }
    if (!changed) return;
    await this.sendNotice(request.userId, request.user.email, 'email-changed', {
      name: request.user.name,
      newEmail: request.newEmail,
    });
  }

  private async checkCurrentPassword(user: User, password: string): Promise<void> {
    if (await this.passwords.verify(user.passwordHash, password)) return;
    throw new ProblemException(
      'CURRENT_PASSWORD_WRONG',
      HttpStatus.BAD_REQUEST,
      'Current password wrong',
      'The current password is wrong.',
      [{ path: 'currentPassword', code: 'custom', message: 'Your current password is wrong' }],
    );
  }

  /** Security notices are best effort: the change has happened either way. */
  private async sendNotice<K extends 'password-changed' | 'email-changed'>(
    userId: string,
    address: string,
    template: K,
    data: MailTemplateData[K],
  ): Promise<void> {
    try {
      await this.mail.send({ to: { name: data.name, address }, template, data });
    } catch (err) {
      this.logger.error(`Notice ${template} to user ${userId} not sent: ${describeError(err)}`);
    }
  }
}

function assertCredentialsUnlocked(user: User): void {
  if (!isSeededUser(user.id)) return;
  throw new ProblemException(
    'ACCOUNT_LOCKED',
    HttpStatus.FORBIDDEN,
    'Account locked',
    "Seeded test accounts can't change their email address or password. Register an account of your own to try this.",
  );
}

function invalidLink(): ProblemException {
  return new ProblemException(
    'VERIFICATION_TOKEN_INVALID',
    HttpStatus.BAD_REQUEST,
    'Invalid email change link',
    'This link is not valid. It may have been replaced by a newer request or cancelled.',
  );
}
