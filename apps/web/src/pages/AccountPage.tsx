import { useQuery } from '@tanstack/react-query';

import { EmailSection } from '../account/EmailSection.js';
import { NameForm } from '../account/NameForm.js';
import { PasswordForm } from '../account/PasswordForm.js';
import { accountQueries } from '../account/queries.js';
import type { AccountDetails } from '../api/account.js';
import { ResendVerification } from '../auth/ResendVerification.js';
import { useSession } from '../auth/session.js';
import { errorMessage } from '../forms/form-errors.js';
import { PageTitle } from '../layout/PageTitle.js';
import { Skeleton } from '../ui/Skeleton.js';
import { TEXT_LINK_CLASS } from '../ui/styles.js';

const ROLE_LABELS = { CUSTOMER: 'Customer', ADMIN: 'Admin' } as const;

/** The logged-in user's details and settings. Behind `RequireAuth`, so the session is loaded. */
export function AccountPage() {
  const { data: session } = useSession();
  if (!session) return null;
  return <AccountSettings userId={session.user.id} />;
}

function AccountSettings({ userId }: { userId: string }) {
  const account = useQuery(accountQueries.details(userId));

  return (
    <div className="max-w-xl">
      <PageTitle title="Your account" />
      <h1 className="text-3xl font-bold tracking-tight">Your account</h1>
      {account.isPending ? (
        <div
          aria-busy="true"
          aria-label="Loading your account"
          className="mt-8 flex flex-col gap-3"
        >
          <Skeleton className="h-5 w-64" />
          <Skeleton className="h-5 w-56" />
          <Skeleton className="h-5 w-72" />
        </div>
      ) : account.isError ? (
        <div className="mt-8 flex flex-col items-start gap-2">
          <p role="alert">{errorMessage(account.error)}</p>
          <button type="button" onClick={() => void account.refetch()} className={TEXT_LINK_CLASS}>
            Try again
          </button>
        </div>
      ) : (
        <Settings account={account.data} />
      )}
    </div>
  );
}

function Settings({ account }: { account: AccountDetails }) {
  return (
    <>
      {!account.emailVerified && (
        <section
          aria-labelledby="verify-email-heading"
          className="mt-6 border border-amber-300 bg-amber-50 p-4"
        >
          <h2 id="verify-email-heading" className="text-lg font-semibold">
            Verify your email address
          </h2>
          <p className="mt-1 mb-4 text-neutral-700">
            We sent a verification link to {account.email}. You need to verify your address before
            you can check out.
          </p>
          <ResendVerification email={account.email} />
        </section>
      )}
      <dl className="mt-8 mb-10 grid grid-cols-[auto_1fr] gap-x-6 gap-y-3">
        <dt className="font-medium text-neutral-600">Name</dt>
        <dd className="break-words">{account.name}</dd>
        <dt className="font-medium text-neutral-600">Email</dt>
        <dd className="break-all">{account.email}</dd>
        <dt className="font-medium text-neutral-600">Email status</dt>
        <dd>{account.emailVerified ? 'Verified' : 'Not verified'}</dd>
        <dt className="font-medium text-neutral-600">Account type</dt>
        <dd>{ROLE_LABELS[account.role]}</dd>
      </dl>
      <div className="flex flex-col gap-10">
        <NameForm account={account} />
        <EmailSection account={account} />
        <PasswordForm locked={account.credentialsLocked} />
      </div>
    </>
  );
}
