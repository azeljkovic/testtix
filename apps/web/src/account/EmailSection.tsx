import { zodResolver } from '@hookform/resolvers/zod';
import { LOCALE, RequestEmailChangeRequestSchema } from '@testtix/shared';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';

import {
  type AccountDetails,
  cancelEmailChange,
  type PendingEmailChange,
  requestEmailChange,
} from '../api/account.js';
import { ApiError } from '../api/errors.js';
import { FormAlert } from '../forms/FormAlert.js';
import { errorMessage, formLevelError, showSubmitError } from '../forms/form-errors.js';
import { SubmitButton } from '../forms/SubmitButton.js';
import { TextField } from '../forms/TextField.js';
import { buttonClass, PANEL_CLASS } from '../ui/styles.js';
import { AccountSection, FormStatus, LockedNote } from './AccountSection.js';
import { useAccountChanged } from './queries.js';

const EMPTY = { newEmail: '', currentPassword: '' };

/** Until when a confirmation link works, in the visitor's time zone: "Dec 8, 2026, 6:05 PM". */
export function formatLinkExpiry(iso: string): string {
  return new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(iso),
  );
}

/** The API's 503 (the email couldn't be sent) carries no code of its own. */
function isMailUnavailable(error: unknown): boolean {
  return error instanceof ApiError && error.status === 503;
}

/**
 * "Email address": the current address, a pending change (with "Cancel change"), and the form that
 * starts a change by emailing a link to the new address (`POST /account/email-change`).
 */
export function EmailSection({ account }: { account: AccountDetails }) {
  const accountChanged = useAccountChanged();
  const request = useMutation({ mutationFn: requestEmailChange, onSuccess: accountChanged });
  const cancel = useMutation({
    mutationFn: cancelEmailChange,
    onSuccess: () => {
      accountChanged({ ...account, pendingEmailChange: null });
    },
  });
  const { control, handleSubmit, setError, reset, formState } = useForm({
    resolver: zodResolver(RequestEmailChangeRequestSchema),
    defaultValues: EMPTY,
  });

  const onSubmit = handleSubmit(async (values) => {
    request.reset();
    cancel.reset();
    try {
      await request.mutateAsync(values);
      reset(EMPTY);
    } catch (error) {
      if (isMailUnavailable(error)) {
        setError('root.server', {
          type: 'server',
          message:
            'We couldn’t send the confirmation email right now. Please try again in a few minutes.',
        });
        return;
      }
      showSubmitError(error, setError, ['newEmail', 'currentPassword']);
    }
  });

  const onCancel = () => {
    if (cancel.isPending) return;
    request.reset();
    cancel.mutate();
  };

  const pending = account.pendingEmailChange;
  const formError = formLevelError(formState.errors);
  return (
    <AccountSection id="email" title="Email address">
      <p className="mb-4 text-neutral-700">
        You log in with <strong className="font-semibold text-neutral-900">{account.email}</strong>.
      </p>
      {account.credentialsLocked ? (
        <LockedNote what="email address" />
      ) : (
        <>
          {pending !== null && (
            <PendingChange
              pending={pending}
              currentEmail={account.email}
              isCancelling={cancel.isPending}
              onCancel={onCancel}
            />
          )}
          {cancel.isError && (
            <div className="mb-6">
              <FormAlert>{errorMessage(cancel.error)}</FormAlert>
            </div>
          )}
          <form
            noValidate
            onSubmit={(event) => void onSubmit(event)}
            className="flex flex-col gap-5"
          >
            {formError !== undefined && <FormAlert>{formError}</FormAlert>}
            <TextField
              control={control}
              name="newEmail"
              label="New email address"
              type="email"
              autoComplete="email"
              description="We’ll email a link to the new address. Your email changes when you open it."
            />
            <TextField
              control={control}
              name="currentPassword"
              label="Current password"
              type="password"
              autoComplete="current-password"
            />
            <div className="flex flex-wrap items-center gap-4">
              <SubmitButton isPending={formState.isSubmitting}>Send confirmation link</SubmitButton>
            </div>
          </form>
        </>
      )}
      {/* Outside the pending box, so it is still on screen to announce a cancelled change. */}
      <div className="mt-4">
        <FormStatus>
          {request.isSuccess &&
            pending !== null &&
            `We sent a confirmation link to ${pending.email}. Open it to finish the change.`}
          {cancel.isSuccess && `Email change cancelled. You keep logging in with ${account.email}.`}
        </FormStatus>
      </div>
    </AccountSection>
  );
}

/** The change waiting for its link to be opened, and "Cancel change". */
function PendingChange({
  pending,
  currentEmail,
  isCancelling,
  onCancel,
}: {
  pending: PendingEmailChange;
  currentEmail: string;
  isCancelling: boolean;
  onCancel: () => void;
}) {
  return (
    <div
      role="group"
      aria-labelledby="pending-email-heading"
      className={`${PANEL_CLASS} mb-6 flex flex-col items-start gap-3 p-4`}
    >
      <h3 id="pending-email-heading" className="font-semibold">
        Change waiting for confirmation
      </h3>
      <p className="text-neutral-700">
        We sent a link to <strong className="font-semibold">{pending.email}</strong>. Until you open
        it, you keep logging in with {currentEmail}. The link works until{' '}
        {formatLinkExpiry(pending.expiresAt)}.
      </p>
      {/* Not React Aria's `isPending`, for the reason given in SubmitButton. */}
      <button
        type="button"
        aria-disabled={isCancelling || undefined}
        onClick={onCancel}
        className={buttonClass('secondary', 'sm')}
      >
        Cancel change
      </button>
    </div>
  );
}
