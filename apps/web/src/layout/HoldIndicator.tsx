import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { NavLink } from 'react-router';

import type { Hold } from '../api/holds.js';
import { useSession } from '../auth/session.js';
import { formatCountdown, useCountdown, useOnCrossing } from '../seats/countdown.js';
import { followHoldChanges, seatQueries } from '../seats/queries.js';

/** When the header warns that a hold is running out, in seconds left. */
export const HOLD_WARNING_SECONDS = 120;

/** What the header announces at `HOLD_WARNING_SECONDS` left. */
export function holdWarning(eventTitle: string): string {
  return `2 minutes left to check out your tickets for ${eventTitle}.`;
}

/**
 * The header's hold pill ("Tickets held · 7:42"): your most recent active hold, on every page, as a
 * link to its checkout. Announces once, politely, when 2 minutes are left. Nothing for visitors.
 */
export function HoldIndicator() {
  const queryClient = useQueryClient();
  const userId = useSession().data?.user.id;
  const latest = useQuery({
    ...seatQueries.latestHold(userId ?? ''),
    enabled: userId !== undefined,
  });
  // The hold whose countdown ran out here: hidden at once, even if a refetch still returns it
  // (a browser clock ahead of the server's), so expiry can't loop.
  const [expiredId, setExpiredId] = useState<string | null>(null);
  const [warning, setWarning] = useState<{ holdId: string; text: string } | null>(null);

  useEffect(() => followHoldChanges(queryClient), [queryClient]);

  const hold = userId === undefined ? null : (latest.data ?? null);
  const shown = hold !== null && hold.id !== expiredId ? hold : null;

  return (
    <>
      {/* Always rendered, so screen readers pick up the warning when it is set. */}
      <div aria-live="polite" className="sr-only">
        {shown !== null && warning?.holdId === shown.id ? warning.text : ''}
      </div>
      {shown !== null && (
        <HoldPill
          key={shown.id}
          hold={shown}
          onWarning={() => {
            setWarning({ holdId: shown.id, text: holdWarning(shown.event.title) });
          }}
          onExpire={() => {
            setExpiredId(shown.id);
            // Another event's hold may be next.
            void queryClient.invalidateQueries({ queryKey: seatQueries.latestHoldKey });
          }}
        />
      )}
    </>
  );
}

interface HoldPillProps {
  hold: Hold;
  onWarning: () => void;
  onExpire: () => void;
}

function HoldPill({ hold, onWarning, onExpire }: HoldPillProps) {
  const seconds = useCountdown(hold.expiresAt, { onExpire });
  useOnCrossing(seconds, HOLD_WARNING_SECONDS, onWarning);
  const urgent = seconds <= HOLD_WARNING_SECONDS;
  const clock = formatCountdown(seconds);

  return (
    <NavLink
      to={`/events/${hold.event.slug}/checkout`}
      end
      // Starts with the visible text; below `sm` only the time shows.
      aria-label={`Tickets held, ${clock} left: ${hold.event.title}`}
      className={`inline-flex items-center gap-1.5 border-2 px-2.5 py-1 font-mono text-sm font-semibold whitespace-nowrap tabular-nums ${
        urgent
          ? 'border-red-700 bg-red-700 text-white hover:border-red-800 hover:bg-red-800'
          : 'border-yellow-400 bg-yellow-400 text-neutral-900 hover:border-yellow-300 hover:bg-yellow-300'
      }`}
    >
      <span className="max-sm:hidden">Tickets held</span>
      <span aria-hidden="true" className="max-sm:hidden">
        ·
      </span>
      <span>{clock}</span>
    </NavLink>
  );
}
