import { SEAT_STATES, type SeatState } from './selection.js';

/**
 * Each state has its own shape or icon as well as its own colour, so the map never relies on colour
 * alone: available seats show their number in an outline, selected ones a tick, seats in your own
 * hold a person, other held ones a clock, sold ones a cross, and seats that aren't on sale are an
 * empty dashed outline.
 */
const STATE_CLASSES: Record<SeatState, string> = {
  AVAILABLE: 'border-2 border-neutral-900 bg-white text-neutral-900',
  SELECTED: 'inverse border-2',
  // In the dark theme an outline, so it doesn't look like a selected seat (yellow there).
  HELD_BY_YOU:
    'border-2 border-neutral-900 bg-yellow-400 text-neutral-900 dark:border-yellow-400 dark:bg-white dark:text-yellow-400',
  HELD: 'border-2 border-amber-600 bg-amber-100 text-amber-900',
  SOLD: 'border-2 border-neutral-500 bg-neutral-300 text-neutral-800',
  NOT_ON_SALE: 'border border-dashed border-neutral-400 bg-transparent text-neutral-400',
};

/** 28 px seats, 32 px on touch screens. */
export const SEAT_GLYPH_CLASS =
  'flex size-7 pointer-coarse:size-8 shrink-0 items-center justify-center text-[0.625rem] font-semibold tabular-nums';

export function seatGlyphClass(state: SeatState): string {
  return `${SEAT_GLYPH_CLASS} ${STATE_CLASSES[state]}`;
}

const ICON_PROPS = {
  viewBox: '0 0 16 16',
  className: 'size-4',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

/** What a seat shows inside its outline. Decorative: the seat's accessible name says it in words. */
export function SeatGlyphContent({ state, number }: { state: SeatState; number?: number }) {
  switch (state) {
    case 'AVAILABLE':
      return <span aria-hidden="true">{number}</span>;
    case 'SELECTED':
      return (
        <svg {...ICON_PROPS}>
          <path d="M3 8.5l3 3 7-7" />
        </svg>
      );
    case 'HELD_BY_YOU':
      return (
        <svg {...ICON_PROPS}>
          <circle cx="8" cy="5.5" r="2.5" />
          <path d="M3.5 13.5c0-2.5 2-4 4.5-4s4.5 1.5 4.5 4" />
        </svg>
      );
    case 'HELD':
      return (
        <svg {...ICON_PROPS}>
          <circle cx="8" cy="8" r="5.5" />
          <path d="M8 5v3l2 1.5" />
        </svg>
      );
    case 'SOLD':
      return (
        <svg {...ICON_PROPS}>
          <path d="M4 4l8 8M12 4l-8 8" />
        </svg>
      );
    case 'NOT_ON_SALE':
      return null;
  }
}

const LEGEND_LABELS: Record<SeatState, string> = {
  AVAILABLE: 'Available',
  SELECTED: 'Selected',
  HELD_BY_YOU: 'Held by you',
  HELD: 'Held',
  SOLD: 'Sold',
  NOT_ON_SALE: 'Not on sale',
};

/** The key to the seat states. "Held by you" is only listed while you hold seats. */
export function SeatLegend({ heldByYou = false }: { heldByYou?: boolean }) {
  const states = heldByYou ? SEAT_STATES : SEAT_STATES.filter((state) => state !== 'HELD_BY_YOU');
  return (
    <section aria-labelledby="seat-key-heading">
      <h2 id="seat-key-heading" className="text-sm font-semibold text-neutral-900">
        Seat key
      </h2>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm text-neutral-700">
        {states.map((state) => (
          <li key={state} className="flex items-center gap-2">
            <span className={seatGlyphClass(state)}>
              <SeatGlyphContent state={state} number={1} />
            </span>
            {LEGEND_LABELS[state]}
          </li>
        ))}
      </ul>
    </section>
  );
}
