import { z } from 'zod';

export const EMAIL_MAX_LENGTH = 254;
export const NAME_MAX_LENGTH = 100;
export const PASSWORD_MIN_LENGTH = 8;
/** argon2 accepts any length; the cap keeps a single request from hashing megabytes. */
export const PASSWORD_MAX_LENGTH = 128;

/** Header that carries the CSRF token on state-changing requests (double-submit with the cookie). */
export const CSRF_HEADER = 'X-CSRF-Token';
/** Cookie holding the session token. HttpOnly, so scripts can't read it. */
export const SESSION_COOKIE = 'testtix_session';
/** Cookie holding the CSRF token. Readable by scripts, which copy it into `X-CSRF-Token`. */
export const CSRF_COOKIE = 'testtix_csrf';

// Validation messages are written for people: the web forms show them next to the field, and the API
// returns them in the `errors` of a validation problem.
const PASSWORD_TOO_LONG = `Password must be at most ${PASSWORD_MAX_LENGTH} characters`;

/** An email address, trimmed and lower-cased (accounts are matched case-insensitively). */
export const EmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(EMAIL_MAX_LENGTH, { error: `Email must be at most ${EMAIL_MAX_LENGTH} characters` })
  .check(z.email({ error: 'Enter a valid email address' }))
  .describe('Email address. Surrounding spaces are removed and it is matched case-insensitively.');

/** A display name: trimmed, 1–100 characters. */
export const NameSchema = z
  .string()
  .trim()
  .min(1, { error: 'Enter your name' })
  .max(NAME_MAX_LENGTH, { error: `Name must be at most ${NAME_MAX_LENGTH} characters` })
  .describe('Display name. Surrounding spaces are removed.');

/** A password being set (registration, password change): the length rules apply. */
export const NewPasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, {
    error: `Password must be at least ${PASSWORD_MIN_LENGTH} characters`,
  })
  .max(PASSWORD_MAX_LENGTH, { error: PASSWORD_TOO_LONG })
  .describe(`${PASSWORD_MIN_LENGTH}–${PASSWORD_MAX_LENGTH} characters, used exactly as typed`);

/** The account's current password, to confirm a change. Only checked against the stored hash. */
export const CurrentPasswordSchema = z
  .string()
  .min(1, { error: 'Enter your current password' })
  .max(PASSWORD_MAX_LENGTH, { error: PASSWORD_TOO_LONG })
  .describe("The account's current password");

export const RegisterRequestSchema = z.strictObject({
  email: EmailSchema,
  password: NewPasswordSchema,
  name: NameSchema,
});

export const LoginRequestSchema = z.strictObject({
  email: EmailSchema,
  // No minimum length beyond 1: login only checks the password, it never enforces the rules.
  password: z
    .string()
    .min(1, { error: 'Enter your password' })
    .max(PASSWORD_MAX_LENGTH, { error: PASSWORD_TOO_LONG }),
});

/** Longest token `POST /auth/verify-email` accepts. Real tokens are 43 characters. */
export const VERIFICATION_TOKEN_MAX_LENGTH = 256;

export const VerifyEmailRequestSchema = z.strictObject({
  token: z
    .string()
    .min(1)
    .max(VERIFICATION_TOKEN_MAX_LENGTH)
    .describe('The `token` query parameter of the link in the verification email'),
});

/** `PATCH /account`: the details a user can change directly. */
export const UpdateAccountRequestSchema = z.strictObject({ name: NameSchema });

export const ChangePasswordRequestSchema = z
  .strictObject({ currentPassword: CurrentPasswordSchema, newPassword: NewPasswordSchema })
  .superRefine((request, ctx) => {
    if (request.newPassword === request.currentPassword) {
      ctx.addIssue({
        code: 'custom',
        path: ['newPassword'],
        message: 'Choose a password different from your current one',
      });
    }
  });

export const RequestEmailChangeRequestSchema = z.strictObject({
  newEmail: EmailSchema.describe(
    'The new email address. It replaces the current one once the link sent to it is opened.',
  ),
  currentPassword: CurrentPasswordSchema,
});

export const ConfirmEmailChangeRequestSchema = z.strictObject({
  token: z
    .string()
    .min(1)
    .max(VERIFICATION_TOKEN_MAX_LENGTH)
    .describe('The `token` query parameter of the link in the email-change email'),
});

/** `POST /auth/password-reset`: ask for a reset link (C7.3). */
export const RequestPasswordResetRequestSchema = z.strictObject({
  email: EmailSchema.describe(
    "The account's email address. The answer is the same whether or not an account uses it.",
  ),
});

/** `POST /auth/password-reset/confirm`: set a new password with the link's token (C7.3). */
export const ResetPasswordRequestSchema = z.strictObject({
  token: z
    .string()
    .min(1)
    .max(VERIFICATION_TOKEN_MAX_LENGTH)
    .describe('The `token` query parameter of the link in the password-reset email'),
  newPassword: NewPasswordSchema,
});

export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;
export type LoginRequest = z.infer<typeof LoginRequestSchema>;
export type VerifyEmailRequest = z.infer<typeof VerifyEmailRequestSchema>;
export type UpdateAccountRequest = z.infer<typeof UpdateAccountRequestSchema>;
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>;
export type RequestEmailChangeRequest = z.infer<typeof RequestEmailChangeRequestSchema>;
export type ConfirmEmailChangeRequest = z.infer<typeof ConfirmEmailChangeRequestSchema>;
export type RequestPasswordResetRequest = z.infer<typeof RequestPasswordResetRequestSchema>;
export type ResetPasswordRequest = z.infer<typeof ResetPasswordRequestSchema>;
