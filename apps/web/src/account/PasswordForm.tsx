import { ChangePasswordRequestSchema, PASSWORD_MIN_LENGTH } from '@testtix/shared';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';

import { changePassword } from '../api/account.js';
import { FormAlert } from '../forms/FormAlert.js';
import { formLevelError, showSubmitError } from '../forms/form-errors.js';
import { type Conversion, type FormatErrors, requestResolver } from '../forms/request-resolver.js';
import { SubmitButton } from '../forms/SubmitButton.js';
import { TextField } from '../forms/TextField.js';
import { AccountSection, FormStatus, LockedNote } from './AccountSection.js';

interface PasswordValues {
  currentPassword: string;
  newPassword: string;
  /** Web only: the new password typed again, so a typo doesn't lock the user out. */
  confirmPassword: string;
}

const EMPTY: PasswordValues = { currentPassword: '', newPassword: '', confirmPassword: '' };

/** The request is the form without the confirmation, which must equal the new password. */
const resolver = requestResolver(
  ChangePasswordRequestSchema,
  ({ currentPassword, newPassword, confirmPassword }: PasswordValues): Conversion => ({
    request: { currentPassword, newPassword },
    errors: confirmationError(newPassword, confirmPassword),
  }),
);

function confirmationError(newPassword: string, confirmPassword: string): FormatErrors {
  if (confirmPassword === '') return { confirmPassword: 'Enter the new password again' };
  if (confirmPassword !== newPassword) return { confirmPassword: 'The passwords don’t match' };
  return {};
}

/** "Password": `PUT /account/password`, which logs the user out everywhere else. */
export function PasswordForm({ locked }: { locked: boolean }) {
  const change = useMutation({ mutationFn: changePassword });
  const { control, handleSubmit, setError, reset, formState } = useForm<
    PasswordValues,
    unknown,
    { currentPassword: string; newPassword: string }
  >({ resolver, defaultValues: EMPTY });

  if (locked) {
    return (
      <AccountSection id="password" title="Password">
        <LockedNote what="password" />
      </AccountSection>
    );
  }

  const onSubmit = handleSubmit(async (request) => {
    change.reset();
    try {
      await change.mutateAsync(request);
      reset(EMPTY);
    } catch (error) {
      showSubmitError(error, setError, ['currentPassword', 'newPassword']);
    }
  });

  const formError = formLevelError(formState.errors);
  return (
    <AccountSection id="password" title="Password">
      <form noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-5">
        {formError !== undefined && <FormAlert>{formError}</FormAlert>}
        <TextField
          control={control}
          name="currentPassword"
          label="Current password"
          type="password"
          autoComplete="current-password"
        />
        <TextField
          control={control}
          name="newPassword"
          label="New password"
          type="password"
          autoComplete="new-password"
          description={`At least ${String(PASSWORD_MIN_LENGTH)} characters. Changing it logs you out on your other devices.`}
        />
        <TextField
          control={control}
          name="confirmPassword"
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
        />
        <div className="flex flex-wrap items-center gap-4">
          <SubmitButton isPending={formState.isSubmitting}>Change password</SubmitButton>
          <FormStatus>
            {change.isSuccess && 'Your password is changed. Your other devices are logged out.'}
          </FormStatus>
        </div>
      </form>
    </AccountSection>
  );
}
