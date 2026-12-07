import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';

import { confirmEmailChange } from '../api/account.js';
import { ApiError } from '../api/errors.js';
import { LinkResult } from '../auth/LinkResult.js';
import { authPagePath } from '../auth/redirect.js';
import { ACCOUNT_QUERY_KEY, SESSION_QUERY_KEY, useSession } from '../auth/session.js';
import { errorMessage } from '../forms/form-errors.js';
import { PageTitle } from '../layout/PageTitle.js';
import { TEXT_LINK_CLASS } from '../ui/styles.js';

/** Landing page of the link in the email-change email: `/confirm-email-change?token=…`. */
export function ConfirmEmailChangePage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const queryClient = useQueryClient();

  // A query rather than a mutation, as on the verify page: confirming is idempotent, and the query
  // runs once per token even when React mounts the page twice (StrictMode).
  const confirmation = useQuery({
    queryKey: ['confirm-email-change', token],
    queryFn: async () => {
      await confirmEmailChange(token);
      // The logged-in user (if it's theirs) now has the new address.
      void queryClient.invalidateQueries({ queryKey: SESSION_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: ACCOUNT_QUERY_KEY });
      return true;
    },
    enabled: token !== '',
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  if (token === '') {
    return (
      <LinkResult title="Email change link incomplete">
        <p>
          This link is missing its code. Open the link from the email again, or copy the whole
          address into your browser.
        </p>
        <StartAgain />
      </LinkResult>
    );
  }
  if (confirmation.isPending) {
    return (
      <>
        <PageTitle title="Changing your email" />
        <p role="status">Changing your email address…</p>
      </>
    );
  }
  if (confirmation.isSuccess) {
    return (
      <LinkResult title="Email address changed">
        <p>
          Your account now uses the address this link was sent to. Log in with it from now on; we
          let your old address know about the change.
        </p>
        <AccountLink />
      </LinkResult>
    );
  }

  const { error } = confirmation;
  const code = error instanceof ApiError ? error.code : undefined;
  if (code === 'VERIFICATION_TOKEN_EXPIRED') {
    return (
      <LinkResult title="Email change link expired">
        <p>This link has expired, so your email address hasn’t changed.</p>
        <StartAgain />
      </LinkResult>
    );
  }
  if (code === 'VERIFICATION_TOKEN_INVALID' || code === 'VALIDATION_ERROR') {
    return (
      <LinkResult title="Email change link not valid">
        <p>
          This link is incorrect, or the change was cancelled or replaced by a newer one. Use the
          link in the latest email.
        </p>
        <StartAgain />
      </LinkResult>
    );
  }
  if (code === 'EMAIL_ALREADY_REGISTERED') {
    return (
      <LinkResult title="Email address already in use">
        <p>
          Another account started using this address after you asked for the change, so your email
          address hasn’t changed.
        </p>
        <StartAgain />
      </LinkResult>
    );
  }
  return (
    <LinkResult title="We couldn’t change your email">
      <p role="alert">{errorMessage(error)}</p>
      <button type="button" onClick={() => void confirmation.refetch()} className={TEXT_LINK_CLASS}>
        Try again
      </button>
    </LinkResult>
  );
}

/** To the account page; through the login page for a visitor (the link works in any browser). */
function AccountLink() {
  const { data: session } = useSession();
  if (session === undefined) return null;
  if (session === null) {
    return (
      <Link to={authPagePath('/login', '/account')} className={TEXT_LINK_CLASS}>
        Log in
      </Link>
    );
  }
  return (
    <Link to="/account" className={TEXT_LINK_CLASS}>
      Go to your account
    </Link>
  );
}

function StartAgain() {
  const { data: session } = useSession();
  if (session === undefined) return null;
  return (
    <p>
      {session === null ? (
        <>
          <Link to={authPagePath('/login', '/account')} className={TEXT_LINK_CLASS}>
            Log in
          </Link>{' '}
          to change your email address again from your account.
        </>
      ) : (
        <>
          You can change your email address again from{' '}
          <Link to="/account" className={TEXT_LINK_CLASS}>
            your account
          </Link>
          .
        </>
      )}
    </p>
  );
}
