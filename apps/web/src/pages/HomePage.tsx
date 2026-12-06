import { CATALOGUE_SEARCH_MAX_LENGTH, type EventCategory } from '@testtix/shared';
import { useQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { Link, useNavigate } from 'react-router';

import { useSession } from '../auth/session.js';
import { EventBoard } from '../catalogue/EventBoard.js';
import { DEFAULT_LIST_PARAMS, toDay, toSearchParams } from '../catalogue/list-params.js';
import { catalogueQueries } from '../catalogue/queries.js';
import { PageTitle } from '../layout/PageTitle.js';
import { Skeleton } from '../ui/Skeleton.js';
import { buttonClass, EYEBROW_CLASS, TEXT_LINK_CLASS } from '../ui/styles.js';

const SECTION_HEADING_CLASS = 'text-3xl font-bold tracking-tight';

/** How many on-sale events the home page shows. */
export const HOME_EVENT_COUNT = 3;

export function HomePage() {
  return (
    <>
      <PageTitle />
      <Hero />
      <OnSaleNow />
      <Categories />
      <HowItWorks />
    </>
  );
}

function Hero() {
  const session = useSession();

  return (
    <section
      aria-labelledby="hero-heading"
      className="grid grid-cols-1 border border-neutral-900 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
    >
      <div className="flex flex-col gap-6 bg-white px-6 py-10 sm:px-10 sm:py-12">
        <p className={EYEBROW_CLASS}>Concerts · Talks · Meetups</p>
        <h1
          id="hero-heading"
          className="text-4xl leading-none font-bold tracking-tight text-balance sm:text-6xl"
        >
          Tickets for concerts, talks and meetups
        </h1>
        <p className="max-w-xl text-lg text-pretty text-neutral-700">
          Pick your seats, hold them while you check out, and get your e-tickets by email.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link to="/events" className={buttonClass('primary', 'lg')}>
            Browse events <span aria-hidden="true">→</span>
          </Link>
          {/* Only once we know nobody is logged in, so the button doesn't flash for members. */}
          {session.data === null && (
            <Link to="/register" className={buttonClass('secondary', 'lg')}>
              Create an account
            </Link>
          )}
        </div>
      </div>
      <div className="flex flex-col justify-between gap-8 border-t border-neutral-900 bg-yellow-400 px-6 py-10 text-neutral-900 scheme-light sm:px-10 sm:py-12 md:border-t-0 md:border-l">
        <HeroSearch />
        <Shortcuts />
      </div>
    </section>
  );
}

const PANEL_LABEL_CLASS = 'font-mono text-sm font-semibold tracking-wide uppercase';

/** Searches the event list: `/events?q=…` (just `/events` for a blank search). */
function HeroSearch() {
  const navigate = useNavigate();
  const inputId = useId();

  return (
    <form
      role="search"
      aria-label="Events"
      onSubmit={(event) => {
        event.preventDefault();
        const value = new FormData(event.currentTarget).get('q');
        const q = typeof value === 'string' ? value.trim() : '';
        const search = toSearchParams({ ...DEFAULT_LIST_PARAMS, q }).toString();
        void navigate(search === '' ? '/events' : `/events?${search}`);
      }}
      className="@container flex flex-col gap-2"
    >
      <label htmlFor={inputId} className={PANEL_LABEL_CLASS}>
        Search events
      </label>
      {/* Side by side only where the input still shows its whole placeholder; else the button goes below. */}
      <div className="flex flex-col border-2 border-neutral-900 bg-white @[19rem]:flex-row">
        <input
          id={inputId}
          name="q"
          type="search"
          maxLength={CATALOGUE_SEARCH_MAX_LENGTH}
          placeholder="Title or performer"
          // No clear (×) button: Chrome and Safari keep room for it even when empty, cutting the placeholder.
          className="min-w-0 flex-1 bg-white px-3 py-3 font-mono text-neutral-900 placeholder:text-neutral-600 [&::-webkit-search-cancel-button]:appearance-none"
        />
        <button type="submit" className={buttonClass('primary', 'md')}>
          Search
        </button>
      </div>
    </form>
  );
}

/** Quick ways into the event list: today's events and each category. */
function Shortcuts() {
  const today = toDay(new Date());
  const shortcuts = [
    { to: `/events?from=${today}&to=${today}`, label: 'Today' },
    ...CATEGORIES.map(({ category, title }) => ({
      to: `/events?category=${category}`,
      label: title,
    })),
  ];

  return (
    <div className="flex flex-col gap-2">
      <p id="shortcuts-label" className={PANEL_LABEL_CLASS}>
        Jump to
      </p>
      <ul aria-labelledby="shortcuts-label" className="grid grid-cols-2 gap-2">
        {shortcuts.map(({ to, label }) => (
          <li key={label}>
            <Link
              to={to}
              className="flex items-center justify-between border-2 border-neutral-900 px-3 py-2.5 font-mono font-semibold text-neutral-900 hover:bg-neutral-900 hover:text-yellow-400"
            >
              {label} <span aria-hidden="true">→</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The next few events with tickets on sale. */
function OnSaleNow() {
  const events = useQuery(
    catalogueQueries.events({
      availability: 'ON_SALE',
      sort: 'date',
      order: 'asc',
      pageSize: HOME_EVENT_COUNT,
    }),
  );

  return (
    <section aria-labelledby="on-sale-heading" className="mt-16">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="on-sale-heading" className={SECTION_HEADING_CLASS}>
          On sale now
        </h2>
        <Link to="/events?availability=ON_SALE" className={`font-mono ${TEXT_LINK_CLASS}`}>
          See all events on sale <span aria-hidden="true">→</span>
        </Link>
      </div>
      {events.isPending ? (
        <>
          <p role="status" className="sr-only">
            Loading events…
          </p>
          <EventBoardSkeleton />
        </>
      ) : events.isError ? (
        <p className="mt-4 text-neutral-700">
          We couldn’t load the events just now.{' '}
          <Link to="/events" className={TEXT_LINK_CLASS}>
            Browse all events
          </Link>
        </p>
      ) : events.data.items.length === 0 ? (
        <p className="mt-4 text-neutral-700">No events are on sale right now. Check back soon.</p>
      ) : (
        <div className="mt-4">
          <EventBoard events={events.data.items} labelledBy="on-sale-heading" />
        </div>
      )}
    </section>
  );
}

/** Placeholder rows while the events load. Hidden from screen readers (the status says it). */
function EventBoardSkeleton() {
  return (
    <ul aria-hidden="true" className="mt-4 border border-neutral-900 bg-white">
      {Array.from({ length: HOME_EVENT_COUNT }, (_, index) => (
        <li
          key={index}
          className="flex animate-pulse gap-6 border-t border-neutral-900 p-4 first:border-t-0 motion-reduce:animate-none"
        >
          <div className="flex w-28 flex-col gap-2">
            <Skeleton className="h-6 w-24" />
            <Skeleton className="h-4 w-20" />
          </div>
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-1/4" />
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-4 w-1/3" />
          </div>
        </li>
      ))}
    </ul>
  );
}

const CATEGORIES: { category: EventCategory; title: string; text: string }[] = [
  {
    category: 'CONCERT',
    title: 'Concerts',
    text: 'Reserved seats or standing room, from club nights to concert halls.',
  },
  {
    category: 'TALK',
    title: 'Talks',
    text: 'Keynotes, lectures and panels. Choose a seat with a good view of the stage.',
  },
  {
    category: 'MEETUP',
    title: 'Meetups',
    text: 'Small, friendly get-togethers. Most are general admission, so just turn up.',
  },
];

function Categories() {
  return (
    <section aria-labelledby="categories-heading" className="mt-16">
      <h2 id="categories-heading" className={SECTION_HEADING_CLASS}>
        Browse by category
      </h2>
      <ul className="mt-4 grid border-t border-l border-neutral-900 sm:grid-cols-3">
        {CATEGORIES.map(({ category, title, text }, index) => (
          <li
            key={category}
            className="relative flex flex-col gap-3 border-r border-b border-neutral-900 bg-white p-6 hover:bg-yellow-100"
          >
            <span aria-hidden="true" className="font-mono text-sm font-semibold text-neutral-600">
              {String(index + 1).padStart(2, '0')}
            </span>
            <h3 className="text-2xl font-bold text-neutral-900">
              <Link
                to={`/events?category=${category}`}
                // The link's ::after covers the card, so a click anywhere opens the list.
                className="after:absolute after:inset-0 after:content-['']"
              >
                {title} <span aria-hidden="true">→</span>
              </Link>
            </h3>
            <p className="text-neutral-700">{text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

const STEPS = [
  {
    title: 'Pick your seats',
    text: 'Choose seats on the seat map, or how many standing tickets you need.',
  },
  {
    title: 'Hold them while you pay',
    text: 'Your tickets are held for you while you check out. A countdown shows the time left, on every page.',
  },
  {
    title: 'Get your e-tickets',
    text: 'Once payment goes through, your tickets arrive by email with a QR code each.',
  },
] as const;

function HowItWorks() {
  return (
    <section
      aria-labelledby="how-it-works-heading"
      className="on-dark mt-16 border border-neutral-900"
    >
      <h2
        id="how-it-works-heading"
        className="border-b border-neutral-700 px-6 py-5 text-2xl font-bold tracking-tight sm:px-8 sm:text-3xl"
      >
        How it works
      </h2>
      <ol className="grid sm:grid-cols-3">
        {STEPS.map(({ title, text }, index) => (
          <li
            key={title}
            className="flex flex-col gap-2 border-neutral-700 p-6 not-last:max-sm:border-b sm:p-8 sm:not-last:border-r"
          >
            <span aria-hidden="true" className="font-mono text-sm font-semibold text-yellow-400">
              STEP {index + 1}/{STEPS.length}
            </span>
            <h3 className="text-xl font-semibold">{title}</h3>
            <p className="text-neutral-300">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
