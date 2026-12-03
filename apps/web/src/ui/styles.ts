/**
 * The app's shared look ("departure board"): black ink, signal yellow, square corners, IBM Plex
 * Mono for labels and actions. Components in `src/ui/` use these; plain elements that can't be one
 * of them (a React Aria `Button`, an `<a download>`) take the class strings directly.
 */

export type ButtonVariant = 'primary' | 'secondary' | 'danger';
export type ButtonSize = 'md' | 'lg' | 'sm';

const BUTTON_BASE =
  'inline-flex items-center justify-center gap-2 border-2 text-center font-mono font-semibold aria-disabled:cursor-wait aria-disabled:opacity-70 disabled:cursor-not-allowed disabled:opacity-60';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'inverse hover:border-neutral-700 hover:bg-neutral-700 dark:hover:border-yellow-300 dark:hover:bg-yellow-300',
  secondary: 'border-neutral-900 bg-white text-neutral-900 hover:bg-yellow-100',
  danger: 'border-red-700 bg-white text-red-800 hover:bg-red-50',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-sm',
  md: 'px-5 py-2.5',
  lg: 'px-6 py-3',
};

/** Classes for anything that looks like a button: `<button>`, a link, a React Aria `Button`. */
export function buttonClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md'): string {
  return `${BUTTON_BASE} ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]}`;
}

/** The confirming button of a destructive dialog: filled, unlike the `danger` variant. */
export const DESTRUCTIVE_BUTTON_CLASS = `${BUTTON_BASE} border-red-700 bg-red-700 px-5 py-2.5 text-white hover:border-red-800 hover:bg-red-800`;

/** An inline link, or a button that reads as one ("Try again"). */
export const TEXT_LINK_CLASS =
  'font-medium text-neutral-900 underline decoration-neutral-900 underline-offset-4 hover:decoration-2';

/** The small label above a title: category, seating, section names. */
export const EYEBROW_CLASS =
  'font-mono text-sm font-medium tracking-wide text-neutral-600 uppercase';

/** A bordered surface: event cards, the tickets panel, the selection summary. */
export const CARD_CLASS = 'border border-neutral-900 bg-white';

/** A quieter surface for grouped controls (filters, notes). */
export const PANEL_CLASS = 'border border-neutral-300 bg-neutral-50';

/** Main navigation links: header and admin sub-navigation. */
export const NAV_LINK_CLASS =
  'font-mono font-medium text-neutral-700 hover:text-neutral-900 hover:underline hover:underline-offset-4 aria-[current=page]:text-neutral-900 aria-[current=page]:underline aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-4';

/** An item in a React Aria menu (account, theme). */
export const MENU_ITEM_CLASS =
  'flex cursor-pointer items-center gap-2 px-3 py-2 text-neutral-800 outline-none data-[focused]:bg-yellow-400 data-[focused]:text-neutral-900 data-[focused]:scheme-light';

/** A grey block standing in for content while it loads. */
export const SKELETON_CLASS = 'bg-neutral-200';
