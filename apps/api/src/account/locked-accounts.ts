import { HttpStatus } from '@nestjs/common';

import { ProblemException } from '../errors/problem.exception.js';
import type { User } from '../generated/prisma/client.js';
import { SEED_FIXTURES } from '../seed/fixtures.js';

const SEEDED_USER_IDS: ReadonlySet<string> = new Set(Object.values(SEED_FIXTURES.users));

/**
 * Whether the user is one of the seeded accounts (`SEEDED_ACCOUNTS`), whose passwords are public.
 * They can't change their email or password, so nobody can lock others out of a shared demo.
 */
export function isSeededUser(userId: string): boolean {
  return SEEDED_USER_IDS.has(userId);
}

/** 403 `account-locked` for a seeded account: its email and password can't change. */
export function assertCredentialsUnlocked(user: Pick<User, 'id'>): void {
  if (!isSeededUser(user.id)) return;
  throw new ProblemException(
    'ACCOUNT_LOCKED',
    HttpStatus.FORBIDDEN,
    'Account locked',
    "Seeded test accounts can't change their email address or password. Register an account of your own to try this.",
  );
}
