import type {
  ChangePasswordRequest,
  RequestEmailChangeRequest,
  UpdateAccountRequest,
} from '@testtix/shared';

import { api, csrfHeader } from './client.js';
import { unwrap } from './errors.js';
import type { components } from './generated/openapi.js';

export type AccountDetails = components['schemas']['AccountDetails_Output'];
export type PendingEmailChange = NonNullable<AccountDetails['pendingEmailChange']>;

/** `GET /account`: the logged-in user, any pending email change, and `credentialsLocked`. */
export async function fetchAccount(signal?: AbortSignal): Promise<AccountDetails> {
  return unwrap(await api.GET('/account', { signal }));
}

/** `PATCH /account`: changes the name. */
export async function updateAccount(body: UpdateAccountRequest): Promise<AccountDetails> {
  return unwrap(await api.PATCH('/account', { params: { header: await csrfHeader() }, body }));
}

/** `PUT /account/password`: ends the user's other sessions; this one stays logged in. */
export async function changePassword(body: ChangePasswordRequest): Promise<void> {
  unwrap(await api.PUT('/account/password', { params: { header: await csrfHeader() }, body }));
}

/** `POST /account/email-change`: emails a confirmation link to the new address. */
export async function requestEmailChange(body: RequestEmailChangeRequest): Promise<AccountDetails> {
  return unwrap(
    await api.POST('/account/email-change', { params: { header: await csrfHeader() }, body }),
  );
}

/** `DELETE /account/email-change`: the pending change's link stops working. */
export async function cancelEmailChange(): Promise<void> {
  unwrap(await api.DELETE('/account/email-change', { params: { header: await csrfHeader() } }));
}

/** `POST /account/email-change/confirm`: the landing page of the link in the email-change email. */
export async function confirmEmailChange(token: string): Promise<void> {
  unwrap(
    await api.POST('/account/email-change/confirm', {
      params: { header: await csrfHeader() },
      body: { token },
    }),
  );
}
