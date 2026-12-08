import { HttpResponse } from 'msw';

import { mockAccountRequest } from './account.js';
import type { RecordedRequest } from './admin.js';

/**
 * Answers `POST /api/auth/password-reset` with `respond(request)` (by default a 202 with no body, as
 * the API always answers) and records each request.
 */
export function mockRequestPasswordReset(
  respond: (request: RecordedRequest) => unknown = () => new HttpResponse(null, { status: 202 }),
): RecordedRequest[] {
  return mockAccountRequest('post', '/auth/password-reset', respond);
}

/**
 * Answers `POST /api/auth/password-reset/confirm` with `respond(request)` (by default a 204) and
 * records each request.
 */
export function mockResetPassword(
  respond: (request: RecordedRequest) => unknown = () => undefined,
): RecordedRequest[] {
  return mockAccountRequest('post', '/auth/password-reset/confirm', respond);
}
