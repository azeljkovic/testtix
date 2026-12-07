import type {
  LoginRequest,
  RegisterRequest,
  RequestPasswordResetRequest,
  ResetPasswordRequest,
} from '@testtix/shared';

import { api, csrfHeader } from './client.js';
import { unwrap } from './errors.js';
import type { components } from './generated/openapi.js';

export type AuthSession = components['schemas']['AuthSession_Output'];
export type AuthUser = components['schemas']['AuthUser_Output'];

/** `GET /auth/me`: the current session, or `null` when nobody is logged in (401). */
export async function fetchSession(signal?: AbortSignal): Promise<AuthSession | null> {
  const result = await api.GET('/auth/me', { signal });
  if (result.response.status === 401) return null;
  return unwrap(result);
}

export async function login(body: LoginRequest): Promise<AuthSession> {
  return unwrap(await api.POST('/auth/login', { params: { header: await csrfHeader() }, body }));
}

export async function register(body: RegisterRequest): Promise<AuthSession> {
  return unwrap(await api.POST('/auth/register', { params: { header: await csrfHeader() }, body }));
}

export async function logout(): Promise<void> {
  unwrap(await api.POST('/auth/logout', { params: { header: await csrfHeader() } }));
}

export async function verifyEmail(token: string): Promise<void> {
  unwrap(
    await api.POST('/auth/verify-email', {
      params: { header: await csrfHeader() },
      body: { token },
    }),
  );
}

export async function resendVerificationEmail(): Promise<void> {
  unwrap(await api.POST('/auth/verify-email/resend', { params: { header: await csrfHeader() } }));
}

/**
 * `POST /auth/password-reset`: emails a reset link if an account uses the address. Always a 202, so
 * the answer never says whether one does.
 */
export async function requestPasswordReset(body: RequestPasswordResetRequest): Promise<void> {
  unwrap(await api.POST('/auth/password-reset', { params: { header: await csrfHeader() }, body }));
}

/** `POST /auth/password-reset/confirm`: sets the new password and ends every session of the user. */
export async function resetPassword(body: ResetPasswordRequest): Promise<void> {
  unwrap(
    await api.POST('/auth/password-reset/confirm', {
      params: { header: await csrfHeader() },
      body,
    }),
  );
}
