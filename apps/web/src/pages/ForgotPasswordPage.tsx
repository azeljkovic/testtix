import { zodResolver } from '@hookform/resolvers/zod';
import { RequestPasswordResetRequestSchema } from '@testtix/shared';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';

import { requestPasswordReset } from '../api/auth.js';
import { FormAlert } from '../forms/FormAlert.js';
import { showSubmitError } from '../forms/form-errors.js';
import { SubmitButton } from '../forms/SubmitButton.js';
import { TextField } from '../forms/TextField.js';
import { PageTitle } from '../layout/PageTitle.js';
import { TEXT_LINK_CLASS } from '../ui/styles.js';

/**
 * `/forgot-password`: asks for a reset link by email. The API answers the same whether or not an
 * account uses the address, and so does this page.
 */
export function ForgotPasswordPage() {
  const send = useMutation({ mutationFn: requestPasswordReset });
  const { control, handleSubmit, setError, setFocus, formState } = useForm({
    resolver: zodResolver(RequestPasswordResetRequestSchema),
    defaultValues: { email: '' },
  });

  // "Send another link" brings the form back (with the address kept) and focuses its field.
  const focusEmail = useRef(false);
  useEffect(() => {
    if (!send.isSuccess && focusEmail.current) {
      focusEmail.current = false;
      setFocus('email');
    }
  }, [send.isSuccess, setFocus]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      await send.mutateAsync(values);
    } catch (error) {
      showSubmitError(error, setError, ['email']);
    }
  });

  if (send.isSuccess) {
    return (
      <LinkSent
        email={send.variables.email}
        onSendAnother={() => {
          focusEmail.current = true;
          send.reset();
        }}
      />
    );
  }

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Forgot your password" />
      <h1 className="text-3xl font-bold tracking-tight">Forgot your password?</h1>
      <p className="mt-4 text-neutral-700">
        Enter the email address you log in with, and we’ll email you a link to choose a new
        password.
      </p>
      <form
        noValidate
        onSubmit={(event) => void onSubmit(event)}
        className="mt-8 flex flex-col gap-5"
      >
        {formState.errors.root?.server && (
          <FormAlert>{formState.errors.root.server.message}</FormAlert>
        )}
        <TextField control={control} name="email" label="Email" type="email" autoComplete="email" />
        <SubmitButton isPending={formState.isSubmitting}>Send reset link</SubmitButton>
      </form>
      <p className="mt-6 text-neutral-600">
        Remembered it?{' '}
        <Link to="/login" className={TEXT_LINK_CLASS}>
          Log in
        </Link>
      </p>
    </div>
  );
}

/** What happens next. The heading takes focus, since the form (and the focused button) is gone. */
function LinkSent({ email, onSendAnother }: { email: string; onSendAnother: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <div className="mx-auto flex max-w-md flex-col items-start gap-4 text-neutral-700">
      <PageTitle title="Check your email" />
      <h1
        ref={heading}
        tabIndex={-1}
        className="text-3xl font-bold tracking-tight text-neutral-900"
      >
        Check your email
      </h1>
      <p>
        If an account uses <strong className="text-neutral-900">{email}</strong>, we’ve sent it a
        link to choose a new password. The link works once, and only for a limited time.
      </p>
      <p>
        No email? Check your spam folder, or{' '}
        <button type="button" onClick={onSendAnother} className={TEXT_LINK_CLASS}>
          send another link
        </button>
        . A new link replaces the one before it.
      </p>
      <Link to="/login" className={TEXT_LINK_CLASS}>
        Back to log in
      </Link>
    </div>
  );
}
