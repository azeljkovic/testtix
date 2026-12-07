/**
 * Navigation state that makes the login page show a notice: after a password reset, which ends
 * every session, the reset page sends the user there. State rather than a query parameter, so a
 * reload or a shared link doesn't repeat it.
 */
export interface LoginPageState {
  passwordReset?: boolean;
}

export const PASSWORD_RESET_STATE: LoginPageState = { passwordReset: true };

/** Whether the login page was opened right after a password reset. */
export function cameFromPasswordReset(state: unknown): boolean {
  return (
    typeof state === 'object' && state !== null && (state as LoginPageState).passwordReset === true
  );
}
