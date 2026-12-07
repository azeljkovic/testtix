import type { ReactNode } from 'react';

import { PageTitle } from '../layout/PageTitle.js';

/** The outcome of opening a link from an email (verify the address, confirm an email change). */
export function LinkResult({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex max-w-2xl flex-col items-start gap-4 text-neutral-700">
      <PageTitle title={title} />
      <h1 className="text-3xl font-bold tracking-tight text-neutral-900">{title}</h1>
      {children}
    </div>
  );
}
