import { PASSWORD_MIN_LENGTH, ResetPasswordRequestSchema } from '@testtix/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';

import { type AuthSession, resetPassword } from '../api/auth.js';
import { ApiError } from '../api/errors.js';
import { LinkResult } from '../auth/LinkResult.js';
import { PASSWORD_RESET_STATE } from '../auth/login-notice.js';
import { ACCOUNT_QUERY_KEY, SESSION_QUERY_KEY } from '../auth/session.js';
import { FormAlert } from '../forms/FormAlert.js';
import { formLevelError, showSubmitError } from '../forms/form-errors.js';
import { passwordConfirmationError } from '../forms/password-confirmation.js';
import { type Conversion, requestResolver } from '../forms/request-resolver.js';
import { SubmitButton } from '../forms/SubmitButton.js';
import { TextField } from '../forms/TextField.js';
import { PageTitle } from '../layout/PageTitle.js';
import { TEXT_LINK_CLASS } from '../ui/styles.js';

interface ResetValues {
  newPassword: string;
  /** Web only: the new password typed again, so a typo doesn't lock the user out. */
  confirmPassword: string;
}

/** The form checks the new password; the token comes from the URL and is added when sending. */
const resolver = requestResolver(
  ResetPasswordRequestSchema.pick({ newPassword: true }),
  ({ newPassword, confirmPassword }: ResetValues): Conversion => ({
    request: { newPassword },
    errors: passwordConfirmationError(newPassword, confirmPassword),
  }),
);

type LinkProblem = 'expired' | 'invalid';

/**
 * Landing page of the link in the password-reset email: `/reset-password?token=…`. Whether the link
 * still works is only known when the new password is sent, so the form comes first.
 */
export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [linkProblem, setLinkProblem] = useState<LinkProblem>();
  const { control, handleSubmit, setError, formState } = useForm<
    ResetValues,
    unknown,
    { newPassword: string }
  >({ resolver, defaultValues: { newPassword: '', confirmPassword: '' } });

  if (token === '') {
    return (
      <LinkResult title="Reset link incomplete">
        <p>
          This link is missing its code. Open the link from the password-reset email again, or copy
          the whole address into your browser.
        </p>
        <AskForNewLink />
      </LinkResult>
    );
  }
  // A token the API would refuse as malformed (too long) is a broken link, not a field error.
  if (
    linkProblem === 'invalid' ||
    !ResetPasswordRequestSchema.shape.token.safeParse(token).success
  ) {
    return (
      <LinkResult title="Reset link not valid">
        <p>
          This link is incorrect, has already been used, or a newer password-reset email has
          replaced it. Your password hasn’t changed.
        </p>
        <AskForNewLink />
      </LinkResult>
    );
  }
  if (linkProblem === 'expired') {
    return (
      <LinkResult title="Reset link expired">
        <p>This link has expired, so your password hasn’t changed.</p>
        <AskForNewLink />
      </LinkResult>
    );
  }

  const onSubmit = handleSubmit(async ({ newPassword }) => {
    try {
      await resetPassword({ token, newPassword });
    } catch (error) {
      const problem = linkProblemOf(error);
      if (problem === undefined) showSubmitError(error, setError, ['newPassword']);
      else setLinkProblem(problem);
      return;
    }
    // Every session of the account has ended, this browser's too (if it had one).
    queryClient.setQueryData<AuthSession | null>(SESSION_QUERY_KEY, null);
    queryClient.removeQueries({ queryKey: ACCOUNT_QUERY_KEY });
    // Replace: going back would only show a link that no longer works.
    await navigate('/login', { replace: true, state: PASSWORD_RESET_STATE });
  });

  const formError = formLevelError(formState.errors);
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Choose a new password" />
      <h1 className="text-3xl font-bold tracking-tight">Choose a new password</h1>
      <p className="mt-4 text-neutral-700">
        Setting a new password logs you out everywhere, so log in with it afterwards.
      </p>
      <form
        noValidate
        onSubmit={(event) => void onSubmit(event)}
        className="mt-8 flex flex-col gap-5"
      >
        {formError !== undefined && <FormAlert>{formError}</FormAlert>}
        <TextField
          control={control}
          name="newPassword"
          label="New password"
          type="password"
          autoComplete="new-password"
          description={`At least ${String(PASSWORD_MIN_LENGTH)} characters.`}
        />
        <TextField
          control={control}
          name="confirmPassword"
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
        />
        <SubmitButton isPending={formState.isSubmitting}>Set new password</SubmitButton>
      </form>
    </div>
  );
}

/** A refused link: expired, or unknown, used, replaced or malformed. Anything else is not the link's fault. */
function linkProblemOf(error: unknown): LinkProblem | undefined {
  if (!(error instanceof ApiError)) return undefined;
  if (error.code === 'VERIFICATION_TOKEN_EXPIRED') return 'expired';
  if (error.code === 'VERIFICATION_TOKEN_INVALID') return 'invalid';
  const tokenRefused = error.problem?.errors.some((fieldError) => fieldError.path === 'token');
  if (error.code === 'VALIDATION_ERROR' && tokenRefused === true) return 'invalid';
  return undefined;
}

function AskForNewLink() {
  return (
    <Link to="/forgot-password" className={TEXT_LINK_CLASS}>
      Ask for a new link
    </Link>
  );
}
