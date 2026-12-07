import { SEED_FIXTURES } from '../seed/fixtures.js';

const SEEDED_USER_IDS: ReadonlySet<string> = new Set(Object.values(SEED_FIXTURES.users));

/**
 * Whether the user is one of the seeded accounts (`SEEDED_ACCOUNTS`), whose passwords are public.
 * They can't change their email or password, so nobody can lock others out of a shared demo.
 */
export function isSeededUser(userId: string): boolean {
  return SEEDED_USER_IDS.has(userId);
}
