import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { activeFilters, type EventListParams, type FilterKey } from './list-params.js';
import { catalogueQueries } from './queries.js';
import { buttonClass } from '../ui/styles.js';

const CHIP_CLASS =
  'inline-flex items-center gap-2 border border-neutral-900 bg-white px-2.5 py-1 font-mono text-sm text-neutral-900 hover:bg-yellow-100';

interface ActiveFiltersProps {
  params: EventListParams;
  /** Removes one search or filter. */
  onRemove: (key: FilterKey) => void;
  /** Removes every search and filter (the sort stays). */
  onClear: () => void;
  /** Takes focus once the last chip is gone, since the chips and "Clear filters" go with it. */
  focusWhenEmpty: () => void;
}

/**
 * The search and filters in effect, as removable chips, and "Clear filters". Shown on every screen
 * size, so a filter hidden behind the "Filters" disclosure is still in view. Nothing renders while
 * no filter is set.
 */
export function ActiveFilters({ params, onRemove, onClear, focusWhenEmpty }: ActiveFiltersProps) {
  const venues = useQuery(catalogueQueries.venues());
  const filters = activeFilters(
    params,
    (slug) => venues.data?.find((venue) => venue.slug === slug)?.name ?? slug,
  );
  const list = useRef<HTMLUListElement>(null);
  // The chip just removed and where it stood: focus moves to the chip that takes its place.
  const removed = useRef<{ key: FilterKey; index: number } | null>(null);

  useEffect(() => {
    const pending = removed.current;
    // Wait until the URL (and so the chips) no longer has it.
    if (pending === null || filters.some(({ key }) => key === pending.key)) return;
    removed.current = null;
    const chips = list.current?.querySelectorAll('button') ?? [];
    const next = chips[Math.min(pending.index, chips.length - 1)];
    if (next) next.focus();
    else focusWhenEmpty();
  });

  if (filters.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <ul ref={list} aria-label="Active filters" className="flex flex-wrap gap-2">
        {filters.map(({ key, label }, index) => (
          <li key={key}>
            <button
              type="button"
              // Contains the visible text, so voice control finds it by what it shows.
              aria-label={`Remove ${label}`}
              onClick={() => {
                removed.current = { key, index };
                onRemove(key);
              }}
              className={CHIP_CLASS}
            >
              {label}
              <span aria-hidden="true">×</span>
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => {
          onClear();
          focusWhenEmpty();
        }}
        className={buttonClass('secondary', 'sm')}
      >
        Clear filters
      </button>
    </div>
  );
}
