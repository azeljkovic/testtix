import { APP_NAME } from '@testtix/shared';
import { Link } from 'react-router';

import { REPOSITORY_URL } from '../app/links.js';
import { ApiStatus } from './ApiStatus.js';

const FOOTER_LINK_CLASS = 'underline underline-offset-4 hover:decoration-2';

export function SiteFooter() {
  return (
    <footer className="border-t border-neutral-900 font-mono text-sm text-neutral-700">
      <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-6 sm:flex-row sm:items-center sm:justify-between">
        <p>
          {APP_NAME} is a practice target for software testing. Tickets and payments are not real.
        </p>
        <div className="flex shrink-0 items-center gap-4">
          <ApiStatus />
          <Link to="/about" className={FOOTER_LINK_CLASS}>
            About
          </Link>
          <a href={REPOSITORY_URL} className={FOOTER_LINK_CLASS}>
            Source code
          </a>
        </div>
      </div>
    </footer>
  );
}
