import { NavLink, Outlet } from 'react-router';
import { NAV_LINK_CLASS } from '../ui/styles.js';

const NAV_ITEMS = [
  // `end`: current on `/admin` only, not on every admin page.
  { to: '/admin', label: 'Overview', end: true },
  { to: '/admin/events', label: 'Events', end: false },
  { to: '/admin/venues', label: 'Venues', end: false },
] as const;

/** The admin area: its own navigation above each admin page. */
export function AdminLayout() {
  return (
    <>
      <nav aria-label="Admin" className="mb-8 border-b border-neutral-200 pb-3">
        <ul className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <li className="text-sm font-semibold tracking-wide text-neutral-500 uppercase">Admin</li>
          {NAV_ITEMS.map(({ to, label, end }) => (
            <li key={to}>
              <NavLink to={to} end={end} className={NAV_LINK_CLASS}>
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <Outlet />
    </>
  );
}
