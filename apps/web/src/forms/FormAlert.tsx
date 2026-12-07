import type { ReactNode } from 'react';

/** A form-level error (not tied to one field). `role="alert"` announces it when it appears. */
export function FormAlert({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
    >
      {children}
    </div>
  );
}

/** A form-level confirmation (not an error), e.g. above the login form after a password reset. */
export function FormNotice({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="border border-green-300 bg-green-50 px-4 py-3 text-sm font-medium text-green-800"
    >
      {children}
    </div>
  );
}
