import { queryOptions, useQueryClient } from '@tanstack/react-query';

import type { AccountDetails } from '../api/account.js';
import { fetchAccount } from '../api/account.js';
import type { AuthSession, AuthUser } from '../api/auth.js';
import { ACCOUNT_QUERY_KEY, SESSION_QUERY_KEY } from '../auth/session.js';

/** Query options for the logged-in user's account (`GET /account`). */
export const accountQueries = {
  all: ACCOUNT_QUERY_KEY,
  /** Keyed by user, so another login in the same tab never sees the previous user's account. */
  details: (userId: string) =>
    queryOptions({
      queryKey: [...ACCOUNT_QUERY_KEY, userId],
      queryFn: ({ signal }) => fetchAccount(signal),
      // A pending change can be confirmed or expire elsewhere.
      staleTime: 0,
    }),
};

/** The session's view of the user: the account without its account-only fields. */
function sessionUserOf({
  pendingEmailChange: _pending,
  credentialsLocked: _locked,
  ...user
}: AccountDetails): AuthUser {
  return user;
}

/**
 * Stores an account the API returned after a change, in the account query and in the session, so
 * everything that shows the user (the header's account menu) shows the change at once.
 */
export function useAccountChanged() {
  const queryClient = useQueryClient();
  return (account: AccountDetails) => {
    queryClient.setQueryData(accountQueries.details(account.id).queryKey, account);
    queryClient.setQueryData<AuthSession | null>(SESSION_QUERY_KEY, (session) =>
      session?.user.id === account.id ? { ...session, user: sessionUserOf(account) } : session,
    );
  };
}
