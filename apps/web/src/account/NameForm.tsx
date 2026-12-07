import { zodResolver } from '@hookform/resolvers/zod';
import { UpdateAccountRequestSchema } from '@testtix/shared';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';

import { type AccountDetails, updateAccount } from '../api/account.js';
import { FormAlert } from '../forms/FormAlert.js';
import { formLevelError, showSubmitError } from '../forms/form-errors.js';
import { SubmitButton } from '../forms/SubmitButton.js';
import { TextField } from '../forms/TextField.js';
import { useAccountChanged } from './queries.js';
import { AccountSection, FormStatus } from './AccountSection.js';

/** "Your name": `PATCH /account`. The header shows the new name as soon as it's saved. */
export function NameForm({ account }: { account: AccountDetails }) {
  const accountChanged = useAccountChanged();
  const update = useMutation({ mutationFn: updateAccount, onSuccess: accountChanged });
  const { control, handleSubmit, setError, reset, formState } = useForm({
    resolver: zodResolver(UpdateAccountRequestSchema),
    defaultValues: { name: account.name },
  });

  const onSubmit = handleSubmit(async (values) => {
    update.reset();
    try {
      const saved = await update.mutateAsync(values);
      // The saved (trimmed) name becomes the form's new starting point.
      reset({ name: saved.name });
    } catch (error) {
      showSubmitError(error, setError, ['name']);
    }
  });

  const formError = formLevelError(formState.errors);
  return (
    <AccountSection id="name" title="Your name">
      <form noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-5">
        {formError !== undefined && <FormAlert>{formError}</FormAlert>}
        <TextField control={control} name="name" label="Name" autoComplete="name" />
        <div className="flex flex-wrap items-center gap-4">
          <SubmitButton isPending={formState.isSubmitting}>Save name</SubmitButton>
          <FormStatus>{update.isSuccess && 'Your name is saved.'}</FormStatus>
        </div>
      </form>
    </AccountSection>
  );
}
