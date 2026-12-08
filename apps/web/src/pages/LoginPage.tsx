import { zodResolver } from '@hookform/resolvers/zod';
import { LoginRequestSchema } from '@testtix/shared';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router';

import { cameFromPasswordReset } from '../auth/login-notice.js';
import { authPagePath, safeRedirectPath } from '../auth/redirect.js';
import { useLogin, useSession } from '../auth/session.js';
import { TestAccounts } from '../auth/TestAccounts.js';
import { FormAlert, FormNotice } from '../forms/FormAlert.js';
import { showSubmitError } from '../forms/form-errors.js';
import { SubmitButton } from '../forms/SubmitButton.js';
import { TextField } from '../forms/TextField.js';
import { PageTitle } from '../layout/PageTitle.js';
import { TEXT_LINK_CLASS } from '../ui/styles.js';

export function LoginPage() {
  const [searchParams] = useSearchParams();
  const redirectParam = searchParams.get('redirectTo');
  const passwordReset = cameFromPasswordReset(useLocation().state);
  const session = useSession();
  const login = useLogin();
  const { control, handleSubmit, setError, formState } = useForm({
    resolver: zodResolver(LoginRequestSchema),
    defaultValues: { email: '', password: '' },
  });

  // Covers both a visitor who is already logged in and a successful login.
  if (session.data) {
    return <Navigate to={safeRedirectPath(redirectParam, '/')} replace />;
  }

  const onSubmit = handleSubmit(async (values) => {
    try {
      await login.mutateAsync(values);
    } catch (error) {
      showSubmitError(error, setError, ['email', 'password'], {
        INVALID_CREDENTIALS: 'The email address or password is incorrect.',
      });
    }
  });

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Log in" />
      <h1 className="text-3xl font-bold tracking-tight">Log in</h1>
      <form
        noValidate
        onSubmit={(event) => void onSubmit(event)}
        className="mt-8 flex flex-col gap-5"
      >
        {formState.errors.root?.server ? (
          <FormAlert>{formState.errors.root.server.message}</FormAlert>
        ) : (
          passwordReset && (
            <FormNotice>Your password is reset. Log in with your new password.</FormNotice>
          )
        )}
        <TextField control={control} name="email" label="Email" type="email" autoComplete="email" />
        <div className="flex flex-col gap-2">
          <TextField
            control={control}
            name="password"
            label="Password"
            type="password"
            autoComplete="current-password"
          />
          <Link to="/forgot-password" className={`${TEXT_LINK_CLASS} self-start text-sm`}>
            Forgot your password?
          </Link>
        </div>
        <SubmitButton isPending={formState.isSubmitting}>Log in</SubmitButton>
      </form>
      <p className="mt-6 text-neutral-600">
        New to TestTix?{' '}
        <Link to={authPagePath('/register', redirectParam ?? '/')} className={TEXT_LINK_CLASS}>
          Create an account
        </Link>
      </p>
      <TestAccounts />
    </div>
  );
}
