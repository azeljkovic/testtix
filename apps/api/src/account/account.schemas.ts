import {
  ChangePasswordRequestSchema,
  ConfirmEmailChangeRequestSchema,
  RequestEmailChangeRequestSchema,
  UpdateAccountRequestSchema,
} from '@testtix/shared';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { AuthUserSchema, toAuthUser } from '../auth/auth.schemas.js';
import type { EmailChangeRequest, User } from '../generated/prisma/client.js';

export const AccountDetailsSchema = AuthUserSchema.extend({
  pendingEmailChange: z
    .object({
      email: z.email().describe('The address the confirmation link was sent to'),
      expiresAt: z.iso.datetime().describe('When the link stops working (server clock)'),
    })
    .nullable()
    .describe(
      'An email change waiting for its link to be opened; null when there is none (or it expired)',
    ),
  credentialsLocked: z
    .boolean()
    .describe(
      "Seeded test accounts can't change their email or password (403 `account-locked`); their name they can",
    ),
}).meta({ id: 'AccountDetails' });

export type AccountDetails = z.infer<typeof AccountDetailsSchema>;

export function toAccountDetails(
  user: User,
  pending: EmailChangeRequest | null,
  credentialsLocked: boolean,
): AccountDetails {
  return {
    ...toAuthUser(user),
    pendingEmailChange:
      pending === null
        ? null
        : { email: pending.newEmail, expiresAt: pending.expiresAt.toISOString() },
    credentialsLocked,
  };
}

export class AccountDetailsDto extends createZodDto(AccountDetailsSchema) {}
export class UpdateAccountRequestDto extends createZodDto(UpdateAccountRequestSchema) {}
export class ChangePasswordRequestDto extends createZodDto(ChangePasswordRequestSchema) {}
export class RequestEmailChangeRequestDto extends createZodDto(RequestEmailChangeRequestSchema) {}
export class ConfirmEmailChangeRequestDto extends createZodDto(ConfirmEmailChangeRequestSchema) {}
