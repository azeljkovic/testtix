import { APP_NAME } from '@testtix/shared';
import { Link, NavLink } from 'react-router';

import { ThemeMenu } from '../theme/ThemeMenu.js';
import { AccountMenu } from './AccountMenu.js';
import { HoldIndicator } from './HoldIndicator.js';

const NAV_ITEMS = [{ to: '/events', label: 'Events' }] as const;

export function SiteHeader() {
  return (
    <header className="on-dark bg-neutral-900 text-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-2 gap-y-2 px-4 py-4 sm:gap-6">
        <Link
          to="/"
          className="flex items-center gap-2.5 font-mono text-xl font-semibold tracking-tight text-white uppercase"
        >
          <span
            aria-hidden="true"
            className="flex size-8 items-center justify-center bg-yellow-400 text-base text-neutral-900"
          >
            TT
          </span>
          {/* Below `sm` the mark alone, so a hold pill and the account menu fit on a phone. */}
          <span className="max-sm:sr-only">{APP_NAME}</span>
          <span className="sr-only"> home</span>
        </Link>
        <nav aria-label="Main" className="mr-auto">
          <ul className="flex gap-6">
            {NAV_ITEMS.map(({ to, label }) => (
              <li key={to}>
                {/* NavLink sets aria-current="page" on the active link. */}
                <NavLink
                  to={to}
                  className="font-mono font-medium text-white decoration-2 underline-offset-4 hover:underline aria-[current=page]:text-yellow-400 aria-[current=page]:underline"
                >
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-2 sm:gap-4">
          <HoldIndicator />
          <ThemeMenu />
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}
