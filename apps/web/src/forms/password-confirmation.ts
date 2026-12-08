import type { FormatErrors } from './request-resolver.js';

/**
 * The web-only check of a "Confirm new password" field: it must equal the new password, so a typo
 * doesn't lock the user out. The confirmation is never sent to the API.
 */
export function passwordConfirmationError(
  newPassword: string,
  confirmPassword: string,
): FormatErrors {
  if (confirmPassword === '') return { confirmPassword: 'Enter the new password again' };
  if (confirmPassword !== newPassword) return { confirmPassword: 'The passwords don’t match' };
  return {};
}
