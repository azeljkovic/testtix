import {
  type BeforeApplicationShutdown,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';

import { assertCredentialsUnlocked, isSeededUser } from '../account/locked-accounts.js';
import { ClockService } from '../clock/clock.service.js';
import { APP_CONFIG } from '../config/config.module.js';
import type { AppConfig } from '../config/config.schema.js';
import { ProblemException } from '../errors/problem.exception.js';
import type { User } from '../generated/prisma/client.js';
import { PrismaService } from '../infra/prisma.service.js';
import { uuidv7 } from '../infra/uuid.js';
import { describeError } from '../logging/describe-error.js';
import type { MailTemplateName } from '../mail/mail-templates.js';
import { type MailMessage, MailService } from '../mail/mail.service.js';
import { formatMinutes } from './email-verification.service.js';
import { PasswordService } from './password.service.js';
import { hashToken, newToken, TOKEN_PATTERN } from './tokens.js';

/** Path of the web app's password-reset page; the link adds `?token=…`. */
export const RESET_PASSWORD_PATH = '/reset-password';

/** Path of the web app's login page, linked from the email to seeded accounts. */
const LOGIN_PATH = '/login';

const MINUTE_MS = 60 * 1000;

/**
 * Password reset by email link (C7.3). A user has at most one link at a time
 * (`password_reset_tokens`): a new request replaces it. The link carries a random token; the
 * database stores only its SHA-256 hash. Expiry (`PASSWORD_RESET_TTL_MINUTES`) is measured with
 * `ClockService`. Unlike verification links, a reset link works once.
 *
 * Asking for a link answers the same for every address, and its email is sent after the answer,
 * so neither the response nor its timing shows which addresses have an account.
 */
@Injectable()
export class PasswordResetService implements BeforeApplicationShutdown {
  private readonly logger = new Logger(PasswordResetService.name);
  /** Emails still being sent, awaited before the mail transport closes. */
  private readonly sending = new Set<Promise<void>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: ClockService,
    private readonly passwords: PasswordService,
    private readonly mail: MailService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /**
   * Emails a reset link to the account using `email`, if there is one that can log in. Seeded
   * accounts get an email saying why there is no link instead. Never fails for the address.
   */
  async request(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    // Accounts that can't log in (seed scenario buyers) don't get a way to.
    if (user === null || !PasswordService.isUsableHash(user.passwordHash)) return;

    if (isSeededUser(user.id)) {
      this.sendInBackground(user, {
        to: { name: user.name, address: user.email },
        template: 'password-reset-unavailable',
        data: { name: user.name, loginUrl: `${this.config.webBaseUrl}${LOGIN_PATH}` },
      });
      return;
    }

    const now = await this.clock.now();
    const token = newToken();
    const fields = {
      tokenHash: hashToken(token),
      expiresAt: new Date(now.getTime() + this.config.passwordResetTtlMs),
      usedAt: null,
      updatedAt: now,
    };
    // One statement (INSERT … ON CONFLICT), so concurrent requests can't collide on `user_id`.
    await this.prisma.passwordResetToken.upsert({
      where: { userId: user.id },
      create: { id: uuidv7(now), userId: user.id, createdAt: now, ...fields },
      update: fields,
    });

    const url = new URL(`${this.config.webBaseUrl}${RESET_PASSWORD_PATH}`);
    url.searchParams.set('token', token);
    this.sendInBackground(user, {
      to: { name: user.name, address: user.email },
      template: 'reset-password',
      data: {
        name: user.name,
        resetUrl: url.toString(),
        expiresIn: formatMinutes(this.config.passwordResetTtlMs / MINUTE_MS),
      },
    });
  }

  /**
   * Sets a new password with a link's token and ends every session of the user. Also verifies the
   * email address (the link proves it) and withdraws a pending email change. 400
   * `verification-token-invalid` for unknown, replaced or used links, 400
   * `verification-token-expired` past expiry.
   */
  async reset(token: string, newPassword: string): Promise<void> {
    if (!TOKEN_PATTERN.test(token)) throw invalidLink();
    const tokenHash = hashToken(token);
    const row = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    if (row === null || row.usedAt !== null) throw invalidLink();

    const now = await this.clock.now();
    if (row.expiresAt.getTime() <= now.getTime()) {
      throw new ProblemException(
        'VERIFICATION_TOKEN_EXPIRED',
        HttpStatus.BAD_REQUEST,
        'Password reset link expired',
        'This link has expired, so your password hasn’t changed. Ask for a new link.',
      );
    }
    // Seeded accounts never get a link; checked again in case one was issued some other way.
    assertCredentialsUnlocked(row.user);

    const passwordHash = await this.passwords.hash(newPassword);
    await this.prisma.$transaction(async (tx) => {
      // Matching on the hash and `usedAt`: a newer request or a concurrent reset wins.
      const { count } = await tx.passwordResetToken.updateMany({
        where: { id: row.id, tokenHash, usedAt: null },
        data: { usedAt: now },
      });
      if (count === 0) throw invalidLink();
      await tx.user.update({ where: { id: row.userId }, data: { passwordHash, updatedAt: now } });
      // Keeps the first verification time if the user is verified already.
      await tx.user.updateMany({
        where: { id: row.userId, emailVerifiedAt: null },
        data: { emailVerifiedAt: now },
      });
      await tx.emailVerificationToken.deleteMany({ where: { userId: row.userId } });
      await tx.emailChangeRequest.deleteMany({ where: { userId: row.userId } });
      await tx.session.deleteMany({ where: { userId: row.userId } });
    });

    // A notice is best effort: the password has changed either way.
    try {
      await this.mail.send({
        to: { name: row.user.name, address: row.user.email },
        template: 'password-changed',
        data: { name: row.user.name, byResetLink: true },
      });
    } catch (err) {
      this.logger.error(
        `Notice password-changed to user ${row.userId} not sent: ${describeError(err)}`,
      );
    }
  }

  /** Resolves once every email started so far has been sent or has failed (tests use it too). */
  async idle(): Promise<void> {
    await Promise.all(this.sending);
  }

  async beforeApplicationShutdown(): Promise<void> {
    await this.idle();
  }

  private sendInBackground<K extends MailTemplateName>(
    user: Pick<User, 'id'>,
    message: MailMessage<K>,
  ): void {
    const sending = this.mail.send(message).catch((err: unknown) => {
      this.logger.error(
        `Email ${message.template} to user ${user.id} not sent: ${describeError(err)}`,
      );
    });
    this.sending.add(sending);
    void sending.finally(() => this.sending.delete(sending));
  }
}

function invalidLink(): ProblemException {
  return new ProblemException(
    'VERIFICATION_TOKEN_INVALID',
    HttpStatus.BAD_REQUEST,
    'Invalid password reset link',
    'This link is not valid. It may have been used already or replaced by a newer one.',
  );
}
