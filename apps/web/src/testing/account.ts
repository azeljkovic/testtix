import { CSRF_HEADER } from '@testtix/shared';
import { http, HttpResponse } from 'msw';

import type { RecordedRequest } from './admin.js';
import { type Schemas, server } from './msw-server.js';

type AccountDetails = Schemas['AccountDetails_Output'];
type AuthUser = Schemas['AuthUser_Output'];

/** `GET /account` for `user`: no pending change and not locked, unless `overrides` say so. */
export function accountOf(user: AuthUser, overrides: Partial<AccountDetails> = {}): AccountDetails {
  return { ...user, pendingEmailChange: null, credentialsLocked: false, ...overrides };
}

/**
 * Answers `GET /api/account` with `account`. `logInAs(user)` already answers it with
 * `accountOf(user)`; call this after it for a pending change or a locked account.
 */
export function mockAccount(account: AccountDetails): void {
  server.use(http.get('/api/account', () => HttpResponse.json(account)));
}

type Method = 'patch' | 'put' | 'post' | 'delete';

/**
 * Answers an account change (`PATCH /api/account`, `PUT /api/account/password`, `POST` / `DELETE
 * /api/account/email-change`, `POST /api/account/email-change/confirm`) with `respond(request)` and
 * records each request. A `Response` is sent as it is; `undefined` is a 204; anything else is JSON
 * with status 200, as the account endpoints answer.
 */
export function mockAccountRequest(
  method: Method,
  path: string,
  respond: (request: RecordedRequest) => unknown = () => undefined,
): RecordedRequest[] {
  const requests: RecordedRequest[] = [];
  server.use(
    http[method](`/api${path}`, async ({ request }) => {
      const text = await request.text();
      const recorded: RecordedRequest = {
        url: new URL(request.url),
        body: text === '' ? undefined : (JSON.parse(text) as unknown),
        csrf: request.headers.get(CSRF_HEADER),
        headers: request.headers,
      };
      requests.push(recorded);
      const result = respond(recorded);
      if (result instanceof Response) return result;
      if (result === undefined) return new HttpResponse(null, { status: 204 });
      return HttpResponse.json(result);
    }),
  );
  return requests;
}
