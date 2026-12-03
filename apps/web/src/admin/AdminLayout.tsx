import { NavLink, Outlet } from 'react-router';
import { NAV_LINK_CLASS } from '../ui/styles.js';

const NAV_ITEMS = [
  { to: '/admin/events', label: 'Events' },
  { to: '/admin/venues', label: 'Venues' },
] as const;

/** The admin area: its own navigation above each admin page. */
export function AdminLayout() {
  return (
    <>
      <nav aria-label="Admin" className="mb-8 border-b border-neutral-200 pb-3">
        <ul className="flex items-center gap-6">
          <li className="text-sm font-semibold tracking-wide text-neutral-500 uppercase">Admin</li>
          {NAV_ITEMS.map(({ to, label }) => (
            <li key={to}>
              <NavLink to={to} className={NAV_LINK_CLASS}>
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
