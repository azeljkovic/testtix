import type { ReactNode } from 'react';

import { PANEL_CLASS } from '../ui/styles.js';

/** One part of the account page: a heading (`<id>-heading`) and its content. */
export function AccountSection({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`${id}-heading`} className="border-t border-neutral-300 pt-6">
      <h2 id={`${id}-heading`} className="mb-4 text-xl font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * A form's success message. Always rendered (empty until there is something to say), so screen
 * readers announce the message when it appears.
 */
export function FormStatus({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="text-sm font-medium text-green-800">
      {children}
    </p>
  );
}

/** Why a seeded test account can't change its email address or password. */
export function LockedNote({ what }: { what: string }) {
  return (
    <p className={`${PANEL_CLASS} p-4 text-neutral-700`}>
      This is a shared test account, so its {what} can’t be changed: everyone uses it to log in.
      Register an account of your own to try this.
    </p>
  );
}
