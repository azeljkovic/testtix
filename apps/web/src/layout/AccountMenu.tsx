import { Button, Menu, MenuItem, MenuTrigger, Popover, Separator } from 'react-aria-components';
import { Link, useLocation } from 'react-router';

import { authPagePath } from '../auth/redirect.js';
import { useLogout, useSession } from '../auth/session.js';
import { MENU_ITEM_CLASS } from '../ui/styles.js';

/** Log in / register links for visitors; a menu with the account, admin and log out for users. */
export function AccountMenu() {
  const { data: session } = useSession();
  const location = useLocation();
  const logout = useLogout();

  // Nothing while the session loads (or fails to), rather than a flash of the wrong state.
  if (session === undefined) return null;

  if (session === null) {
    return (
      <div className="flex items-center gap-4">
        <Link
          to={authPagePath('/login', location)}
          className="font-mono font-medium whitespace-nowrap text-white hover:underline hover:underline-offset-4"
        >
          Log in
        </Link>
        <Link
          to={authPagePath('/register', location)}
          className="border-2 border-yellow-400 bg-yellow-400 px-3 py-1.5 font-mono font-semibold text-neutral-900 hover:border-yellow-300 hover:bg-yellow-300"
        >
          Register
        </Link>
      </div>
    );
  }

  const { user } = session;
  return (
    <div className="flex items-center gap-3">
      {logout.isError && (
        <p role="alert" className="text-sm font-medium text-red-300">
          Couldn’t log out. Try again.
        </p>
      )}
      <MenuTrigger>
        <Button
          // Starts with the visible text (the name), so voice control users can say what they see.
          aria-label={`${user.name}, account menu`}
          className="flex items-center gap-1 font-mono font-medium text-white hover:underline hover:underline-offset-4"
        >
          {/* Names can be 100 characters long. */}
          <span className="max-w-40 truncate sm:max-w-64">{user.name}</span>
          <span aria-hidden="true">▾</span>
        </Button>
        <Popover
          placement="bottom end"
          className="min-w-56 border border-neutral-900 bg-white p-1 shadow-lg"
        >
          <p className="px-3 pt-2 pb-1 font-mono text-xs text-neutral-600">
            Logged in as {user.email}
          </p>
          <Menu aria-label="Account" className="outline-none">
            <MenuItem href="/account" className={MENU_ITEM_CLASS}>
              Account
            </MenuItem>
            <MenuItem href="/orders" className={MENU_ITEM_CLASS}>
              Your orders
            </MenuItem>
            {user.role === 'ADMIN' && (
              <MenuItem href="/admin" className={MENU_ITEM_CLASS}>
                Admin
              </MenuItem>
            )}
            <Separator className="my-1 border-t border-neutral-200" />
            <MenuItem
              onAction={() => {
                logout.mutate();
              }}
              className={MENU_ITEM_CLASS}
            >
              Log out
            </MenuItem>
          </Menu>
        </Popover>
      </MenuTrigger>
    </div>
  );
}
