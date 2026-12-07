# TestTix — Tech stack decisions

Status: draft v2 (2026-11-17), updated for C1.2 (2026-11-21)
Legend: **[Decided]** = chosen by Aleksandar · **[Proposed]** = default pick, open to change

---

## 1. Repository and tooling

| Area            | Decision                                                      | Status   |
| --------------- | ------------------------------------------------------------- | -------- |
| Repo shape      | Monorepo with the whole app                                   | Decided  |
| Package manager | pnpm workspaces                                               | Proposed |
| Task runner     | Turborepo (build/test/lint caching)                           | Proposed |
| Language        | TypeScript everywhere, `strict: true`                         | Proposed |
| Runtime         | Node.js current LTS (24.x), pinned via `.nvmrc` and `engines` | Proposed |
| Lint / format   | ESLint (flat config) + Prettier                               | Proposed |
| Licence         | MIT (public practice app)                                     | Proposed |

**Layout**

```
apps/
  web/             React frontend
  api/             NestJS backend
  fake-payments/   fake payment provider (separate service)
packages/
  shared/          Zod schemas, shared types, constants
  config/          shared tsconfig, ESLint, Prettier configs
docker/            compose files, Dockerfiles
```

**Test split [Decided]**

- **This repo:** tests tightly coupled to code: unit, component and API integration tests.
- **Separate repo:** UI e2e, API e2e, performance (k6). It treats TestTix as a black box and runs against published Docker images or the hosted demo.

---

## 2. Frontend (`apps/web`)

| Area         | Decision                                                                                                                            | Status   |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Framework    | React                                                                                                                               | Decided  |
| Build        | Vite SPA (clean frontend/backend split, no SSR)                                                                                     | Proposed |
| Routing      | React Router                                                                                                                        | Proposed |
| Server state | TanStack Query                                                                                                                      | Proposed |
| Forms        | React Hook Form + Zod resolver (schemas from `packages/shared`)                                                                     | Proposed |
| API client   | `openapi-typescript` + `openapi-fetch`, generated from the API's OpenAPI spec                                                       | Proposed |
| Styling      | Tailwind CSS                                                                                                                        | Proposed |
| Components   | React Aria Components for general accessible primitives; **seat map hand-built** so its accessibility issues are fully controllable | Proposed |

Notes:

- Search input is debounced (fixed, documented delay) on purpose to support the debounced-search demo.
- All interactive elements get stable accessible names. `data-testid` is used only where no good accessible locator exists, so locator strategy stays a meaningful exercise.

**Versions and notes (C0.6)**

- **React 19, React Router 8, Vite 8, Tailwind CSS 4** (via `@tailwindcss/vite`, no `tailwind.config`), TanStack Query 5, React Aria Components 1.x. React Router is used in data mode (`createBrowserRouter` with a shared route table), not framework mode, since the app is a plain SPA.
- **Document titles** use React 19's built-in `<title>` hoisting (`PageTitle`), no helmet library.
- **React Aria + React Router:** `RootLayout` wraps the app in React Aria's `RouterProvider`, so React Aria links and menus navigate client-side.
- **API calls** go to `/api/*` on the page's own origin. The Vite dev server proxies them to the API and strips the prefix; production gets the same rule from Caddy (C6.1). This avoids CORS entirely. Since C0.7 every call goes through the typed client (§3, "Shared schemas and the OpenAPI client").
- **Lint:** the shared ESLint config gains a `react` option with `eslint-plugin-react-hooks` (recommended rules, including the React Compiler checks). `eslint-plugin-jsx-a11y` is left out because it doesn't support ESLint 10 yet; axe checks in component tests cover accessibility.
- **Component tests:** Vitest with jsdom, React Testing Library and user-event. MSW 3 answers API calls (`onUnhandledFrame: 'error'`, so an unmocked request fails the test). `vitest-axe` 0.1 still declares its matcher types for an old Vitest, so `src/testing/axe.ts` re-declares `toHaveNoViolations` for Vitest's `Matchers` interface; jsdom can't measure colour contrast, so that axe rule is off in component tests and left to e2e.

**Auth pages (C1.6)**

- **Forms:** React Hook Form 7 with `@hookform/resolvers` 7 (`zodResolver`) and the request schemas from `packages/shared`, so the form and the API validate with the same rules. The shared schemas carry the human-readable messages the forms show (the API returns the same text in `errors`). `zod` is a direct dependency of the web app at the shared package's version. Fields are React Aria `TextField`s bound with RHF's `Controller` (`validationBehavior="aria"`, so no browser validation bubbles); a failed submit focuses the first invalid field.
- **Server errors:** `showSubmitError()` puts the problem's field `errors` on matching fields (e.g. `email` for `email-already-registered`) and anything else in a form-level `role="alert"`, worded per error code.
- **CSRF:** every state-changing call passes `params: { header: await csrfHeader() }`. The spec marks `X-CSRF-Token` required, so the typed client refuses a call without it. `csrfHeader()` reads the `testtix_csrf` cookie and calls `GET /auth/csrf` only when there's none.
- **Session:** one TanStack Query (`sessionQuery`, `GET /auth/me`) that is `null` when logged out (401). Login and register write the session into it; logout navigates home first (with `flushSync`, since React Router renders navigations as transitions and `navigate` can resolve before the new page is on screen), then clears it, so a guarded page doesn't bounce to the login page. `flushSync` needs the `RouterProvider` from `react-router/dom`.
- **Route guards** are layout routes (`<RequireAuth />`, `<RequireAuth role="ADMIN" />`) rather than loaders, so the route table stays a plain array shared with tests. Anonymous visitors go to `/login?redirectTo=…`; a logged-in user without the role sees "Access denied" at the same URL. `redirectTo` only accepts same-origin paths (no open redirect).
- **No React Aria `isPending` buttons.** It announces through a body-level live region whose node points at the button by ID; after a successful submit navigates away, that reference dangles for up to 7 s, and an axe scan flags it. Submit buttons are native buttons with `aria-disabled` while pending.
- The verification landing page runs `POST /auth/verify-email` as a query (not a mutation): it is idempotent, and a query runs once per token even when StrictMode mounts the page twice.
- The bundle passed Vite's 500 kB warning (about 670 kB, 210 kB gzipped, mostly React DOM, React Aria and Zod). After the catalogue pages (C2.3) it is about 705 kB (218 kB gzipped); route-level code splitting is still open.

**Event pages (C2.3)**

- **List state lives in the URL query** (`useSearchParams`), with the API's parameter names. `parseListParams()` (`src/catalogue/list-params.ts`) checks each value with the shared enum schemas and drops what the API wouldn't accept, so a hand-edited link never turns into a 400. Every change is a pushed history entry; the search box pushes one when its debounce fires, not per keystroke.
- **Debounce:** `SEARCH_DEBOUNCE_MS` (300) lives in `packages/shared` so tests outside the repo can use the same number. `SearchBox` keeps the typed text in local state and commits it after the pause through `useEffectEvent`, so a re-render (results arriving) doesn't restart the timer. Enter commits at once. When the URL's `q` changes from outside (back button, "Clear filters") the box takes the new value; its own commit doesn't overwrite what was typed since.
- **Native `<select>` and `<input type="date">`** for the filters rather than React Aria's `Select` / `DatePicker`: they are accessible as they are, behave the same in jsdom and real browsers, and are what most testers expect to drive (`selectOption`, `fill('2026-12-01')`). React Aria stays for menus and links.
- **Dates:** event times are shown in the venue's time zone (`Intl.DateTimeFormat` with `timeZone`), as printed on a ticket. The "From" / "To" filter days are local to the browser, with "To" included (the API's `to` is exclusive, so it gets the next midnight).
- **No `keepPreviousData`:** a new query shows the loading state (placeholder cards and "Loading events…") until its results arrive, so every list change has an observable loading → loaded transition; revisiting a list is instant from the cache.
- The app's query client doesn't retry 4xx responses (a 404 event, an invalid query); network errors and 5xx still get three retries.
- "Choose seats" links to `/events/:slug/seats`, the seat map (C3.3).

**Admin area (C2.4)**

- **Routes** sit under one `<RequireAuth role="ADMIN" />` layout route and an `AdminLayout` (an "Admin" sub-navigation): `/admin/events` (list, `?status=` and `?page=` in the URL), `/admin/events/new`, `/admin/events/:eventId` (details, status actions, batches), `…/edit`, `…/batches/new`, `/admin/venues`, `/admin/venues/new` and `/admin/venues/:venueId`. `/admin` redirected to `/admin/events` until U7 made it the overview. Pages address events by ID, as the admin API does.
- **Venue pages are in scope** although the plan only names event pages: "seated, GA or mixed sections" come from the venue layout, so creating one needs the layout editor (`useFieldArray`). Releasing individual seats (`seatIds`) stays API-only until the seat map (C3.3) gives a seat picker.
- **Form values aren't requests.** Admin forms keep text as typed (numbers, dollars, wall-clock times). `requestResolver(schema, convert)` (`src/forms/request-resolver.ts`) converts the values, then validates the result with the shared request schema, so form and API share rules and messages; conversion errors (a malformed price, a skipped time) take the place of schema errors on their field, and errors on paths that aren't fields go to `root.schema`. Messages only a form can produce (dollar format, time zones) live in the web app.
- **Times are entered in the venue's time zone**, matching how they are shown and printed. `datetime-local` inputs hold wall-clock time; `fromZonedLocal()` / `toZonedLocal()` (`src/admin/zoned-time.ts`) convert with `Intl` only, no date library: a time that happens twice is the earlier instant, one the clocks skip is refused.
- **Edits send only changed fields:** the form's request is compared with the request built from the loaded event or venue, so an unchanged past `startsAt` isn't re-validated and an unchanged layout isn't replaced (which would issue new seat IDs).
- **Native controls** (`SelectField`, `DateTimeField`, `CheckboxField` in `src/forms/NativeFields.tsx`) as in the catalogue filters; text and number fields stay React Aria `TextField`s, with `inputMode` for numbers so testers can still type anything. Irreversible actions (cancel, delete) confirm in a React Aria `alertdialog`.
- **Caching:** a change writes the returned event into its query and marks the admin lists and the public catalogue stale (`eventChanged()` / `venueChanged()` in `src/admin/queries.ts`), so a published event shows up in `/events` straight away.
- `packages/shared` gains `BATCH_EMPTY_MESSAGE`, and a missing event time now says "Enter the start time" (API too) instead of the ISO 8601 format message.
- Bundle after C2.4: about 760 kB (232 kB gzipped). The admin pages are a good first candidate for route-level code splitting.

**Seat map (C3.3)**

- `/events/:slug/seats` loads the event by slug (for its ID, title and sections), then `GET /events/{eventId}/seats` (`seatQueries` in `src/seats/queries.ts`, `staleTime: 0` so it refetches on mount and window focus). It shows only the venue sections the event sells (the catalogue event's `sections`, which include scheduled releases), so a GA-only event at a mixed venue doesn't show a grid of unsellable seats.
- **Hand-built, no React Aria**, as decided: each seated section is a `role="grid"` labelled by its heading (`SeatGrid`), with a `rowheader` per row and a `gridcell` per seat. One tab stop per grid (roving tabindex, starting on the first available seat); arrows, Home / End and Ctrl+Home / Ctrl+End move (`nextPosition()` in `src/seats/grid-navigation.ts`), without wrapping; Enter or Space toggles. Keyboard and click handling is delegated to the grid and finds the seat by its `data-row` / `data-col`. Unavailable seats stay focusable with `aria-disabled="true"`; while the event isn't on sale the grid is `aria-readonly` and nothing has `aria-selected`.
- **Seat names** are "Stalls, row B, seat 12, $89.00, available"; the last part is the state (`selected` replaces `available`), so the state is in the name as well as in `aria-selected`, which screen readers announce inconsistently for grid cells. States differ by icon or shape as well as colour (number in an outline, tick, clock, cross, dashed outline), with a "Seat key" legend.
- **GA stepper is a hand-built spin button**, not React Aria's `NumberField`: in RAC 1.22 that renders a plain textbox (`aria-roledescription="Number field"`, no `spinbutton` role or `aria-valuemin` / `aria-valuemax`), so the limits wouldn't be announced. `GaStepper` is an `<input role="spinbutton">` with `aria-valuenow/min/max` (Arrow Up / Down, Page Up / Down by 5, Home / End; typed values are clamped on blur or Enter) between − / + buttons that use `aria-disabled` at the limits so they keep focus. Its maximum is the places left, capped by what the order limit leaves.
- **Selection** is page state (`Selection` in `src/seats/selection.ts`, shaped like a hold request), not the URL. `summarize()` checks it against the current map (venue, row, seat order; GA priced cheapest first like the API); when a refetched map takes seats away, `pruneSelection()` drops them (the "adjust state on prop change" pattern, no effect). The order's `maxTicketsPerOrder` covers seats and GA together; trying to go past it announces `HOLD_MESSAGES.tooMany()`.
- **Live region:** one `role="status"` (visually hidden) announces seat changes, − / + presses and removals with the new count and total, e.g. "Added Stalls, row A, seat 3. 1 ticket, $89.00 in total." A repeated message gets a no-break space appended so it is read again. Changes made in the spin button itself aren't announced twice. Removing a line in "Your selection" moves the focus to its heading.
- Bundle after C3.3: about 777 kB (237 kB gzipped).

**Hold flow (C3.4)**

- **API calls** live in `src/api/holds.ts`: `fetchCurrentHold()` (404 → `null`), `createHold()`, `releaseHold()` (404 counts as released) and `ticketsUnavailable(error)`, which reads the 409's `unavailableSeatIds` / `gaShortfalls` with the shared `TicketsUnavailableProblemSchema`. `ApiError` now keeps the raw `body`, since `ProblemDetailsSchema` strips extension members. The current hold is a query (`seatQueries.currentHold(eventId)`, enabled only with a session); creating and releasing write their result into it with `setQueryData`, and every hold change refetches the seat map.
- **Countdown from the browser clock**, as planned: `useCountdown()` (`src/seats/countdown.ts`) keeps the `Date.now()` of the last tick in state, shows `ceil((expiresAt − now) / 1000)` seconds, and sets one `setTimeout` to the next whole second, measured from `Date.now()` when the effect runs (not from the render's `now`, which may be late). Nothing is decremented per tick, so a throttled background tab and a faked clock (Playwright's `page.clock`, Vitest's fake timers) show the right time. Server and browser clocks are assumed to agree, with no skew correction: in test mode, tests that move the server clock move the browser's too. The server stays the authority: at "0:00" the page refetches the map, and the API refuses an expired hold anyway.
- **The map is read-only while a hold is active.** The seat map doesn't say whose hold a seat is in, so your own held seats show as `held`; editing a hold in place would need that. To change tickets, release and hold again. A new hold replaces the old one on the server anyway.
- **Focus:** the hold panel's heading takes the focus when a hold is made, and the "Your selection" heading when a hold is released (or expires while the focus is inside the panel), so the focus is never left on a button that disappeared. Announcements go through the page's one `role="status"`; the expiry banner and errors are `role="alert"`. The timer is `role="timer"` (not live), with a single "less than a minute" announcement instead of per-second chatter.
- **Hold button** is a native `disabled` button while nothing is chosen (or the session / current hold is loading) and `aria-disabled` while the request runs, like `SubmitButton`.
- **Tests with a fake clock:** `fakeClockAt(now)` (`src/testing/fake-clock.ts`) fakes `Date`, `setTimeout` and `clearTimeout`, as `page.clock` does. Testing Library's `waitFor` and user-event wait on a faked `setTimeout`, so tests wait with `settleWithFakeClock()` and click with `fireEvent`. The fetch stack only finishes once a faked clock moves, so `settleWithFakeClock()` moves it 1 ms per round and the test puts it back with `vi.setSystemTime()`; `advanceClock(ms)` moves a second per `act()`, so each tick's effect schedules the next one. MSW helpers in `src/testing/holds.ts` build holds from a seat map (`holdOf()`), and mock the current hold, creating, releasing and the 409 body.
- Bundle after C3.4: about 785 kB (239 kB gzipped).

---

## 3. Backend (`apps/api`)

| Area       | Decision                                                                                                              | Status   |
| ---------- | --------------------------------------------------------------------------------------------------------------------- | -------- |
| Framework  | NestJS                                                                                                                | Decided  |
| HTTP layer | Fastify (`@nestjs/platform-fastify`), not Express                                                                     | Proposed |
| API style  | REST + OpenAPI 3 (served at `/docs` and `/openapi.json`)                                                              | Proposed |
| Validation | Zod via `nestjs-zod`, with schemas shared with the frontend, as the single source of truth for validation and OpenAPI | Proposed |
| Logging    | `nestjs-pino` (structured JSON logs with request IDs)                                                                 | Proposed |
| Metrics    | Prometheus endpoint `/metrics` (`@prometheus-io/client`, the successor of the deprecated `prom-client`)               | Proposed |
| Modules    | ESM (`"type": "module"`, `NodeNext`), compiled by `tsc`; Vitest uses `unplugin-swc` for decorator metadata            | Proposed |
| Errors     | `application/problem+json` (RFC 9457) for every error, plus `requestId` and `errors[]`; see `docs/testing-guide.md`   | Proposed |

**Versions and notes (C0.4)**

- **NestJS 11, not 12.** `nestjs-zod` 5.x declares `@nestjs/common` `^10 || ^11` as its peer range, and Nest 11 is still maintained. Upgrade to 12 once `nestjs-zod` supports it (same rule as the TypeScript pin).
- **ESM works with Nest.** No friction in C0.4: `tsc` output runs on Node directly, and `nestjs-zod`, `nestjs-pino` and `@nestjs/swagger` load as ESM or CJS without issues. Nest's DI needs `experimentalDecorators` + `emitDecoratorMetadata`, which `tsc` and SWC support (esbuild and oxc don't, hence SWC in Vitest).
- **Readiness** checks Postgres through Prisma (`SELECT 1`, since C0.5) and Redis with `ioredis`, which stays as the Redis client for BullMQ (C3.2).
- **Fastify instead of Express** (changed during C0.4 review): faster under the ticket-drop load the k6 tests will apply, and its request lifecycle gives every request an ID before body parsing. Nest-level code (controllers, filters, guards, `nestjs-zod`, `nestjs-pino`) is adapter-independent; only code that touches the raw request or reply uses Fastify types. Swagger UI on Fastify needs `@fastify/static`.
- **Request IDs** come from Fastify's `genReqId`: a well-formed incoming `X-Request-Id` is reused, anything else is replaced with a UUID. An `onRequest` hook echoes it in the response header, and pino-http logs the same ID, so even a request rejected for malformed JSON has one.

**Shared schemas and the OpenAPI client (C0.7)**

- **`packages/shared`** holds what the API and the web app both need at runtime: enums (`ROLES`, `ORDER_STATUSES`, each with a Zod schema), error codes, the `ProblemDetails` schema and money constants. Response schemas only the API uses (e.g. health) stay in the API, and the web app gets their types from the spec. Request schemas that web forms validate with (C1.6 onwards) go in `shared`. Prisma enums (C1.2) must use the same values.
- **Error codes** are the problem `type`: `PROBLEM_TYPES` maps each code to `urn:testtix:problem:<code in kebab case>` (`VALIDATION_ERROR` → `urn:testtix:problem:validation-error`), and `errorCodeOf(type)` maps back. Error bodies don't get a separate `code` field; RFC 9457 already makes `type` the machine-readable identifier. Chunks add codes as they add errors, e.g. `QUEUE_REQUIRED` in C5.1.
- **Pipeline:** `pnpm openapi` runs a Turborepo task chain: build the API → `node dist/openapi/export-openapi.js` writes `apps/api/openapi.json` → `openapi-typescript` writes `apps/web/src/api/generated/openapi.ts`. The export boots Nest in **preview mode**, which resolves modules and routes without creating providers, so it needs no Postgres, Redis or env vars. A unit test checks that it matches what `GET /openapi.json` serves.
- **Both generated files are committed**, so building the web app doesn't depend on building the API, and API changes show up as spec diffs in review. Prettier and ESLint skip them. CI runs `pnpm openapi:check` (regenerate, then `git diff --exit-code`, plus a check for untracked files) and uploads `openapi.json` as the `openapi-spec` artifact.
- **Client:** `openapi-fetch` (`apps/web/src/api/client.ts`). It looks `fetch` up on each call so MSW, installed after import, still intercepts requests in tests. `unwrap()` returns the data or throws an `ApiError` with `status`, the parsed `problem` and its `code`.
- **`openapi-typescript` 7.13 declares a TypeScript `^5` peer.** It works with TS 6, and `pnpm.peerDependencyRules.allowedVersions` records the exception. Remove it once a release accepts TS 6.
- The spec's `info.version` comes from `apps/api/package.json`. Release PRs bump both (`openapi.json` is a release-please extra file, C6.4), so `openapi:check` stays green.
- **Fixed in C0.7:** since C0.4, `components.schemas.ProblemDetails` had been emitted as a `$ref` to `#/definitions/ProblemDetails`, which doesn't exist in an OpenAPI document (`z.toJSONSchema` nests a schema that has an `id`). It's now generated in Zod's registry mode, and a unit test checks that every `$ref` in the spec resolves. `openapi-typescript` refused the old spec, which is how the bug surfaced.

### 3.1 Database

| Area       | Decision                                                                           | Status   |
| ---------- | ---------------------------------------------------------------------------------- | -------- |
| Database   | PostgreSQL                                                                         | Decided  |
| ORM        | Prisma                                                                             | Decided  |
| Migrations | `prisma migrate`                                                                   | Proposed |
| Seed data  | Deterministic seed script (Faker with a fixed seed) and a few named fixture events | Proposed |

**Versions and notes (C0.5)**

- **Prisma 7, not 8.** npm's `latest` tag for `prisma` points at an 8.0 release candidate; v1 uses the newest stable release (7.10.x). Upgrade once 8 is stable.
- **Prisma 7 setup:** the `prisma-client` generator writes TypeScript into `apps/api/src/generated/prisma` (git-ignored, ESM, `.js` import extensions), which `tsc` compiles with the rest of the API. Turbo's `generate` task runs `prisma generate` before build, typecheck, lint and tests. The connection URL lives in `apps/api/prisma.config.ts` (Prisma 7 no longer puts it in the schema or reads `.env` itself, so the config loads the root `.env`).
- **Driver adapter:** Prisma 7 has no built-in query engine; `PrismaService` connects through `@prisma/adapter-pg` (node-postgres). The pool connects lazily, so the API still starts while Postgres is down.
- **Naming:** models are PascalCase/camelCase in Prisma and snake_case in Postgres (`@@map` / `@map`), e.g. `User` → `users`. Primary keys are UUIDv7 (`@default(uuid(7)) @db.Uuid`).
- **pnpm build scripts:** `prisma` and `@prisma/engines` are allowed to run install scripts (`onlyBuiltDependencies`), so the migration engine is downloaded at install time.

**Data model (C1.2)**

- Models: `User`, `Session`, `Venue`, `Section` (`SEATED` with seats, or `GA` with a capacity), `Seat`, `Event`, `TicketBatch`, `InventoryUnit`, `Hold`, `Order`, `OrderItem`, `Ticket`, `PaymentEvent`. Seated and GA tickets are both `InventoryUnit` rows (one per sellable ticket, `seatId` null for GA), created when a batch is released; a batch's `releasesAt` keeps scheduled inventory off sale.
- **`Hold` is its own model** (added to the plan's list in C1.2): C3.1 needs hold IDs (`DELETE /holds/:id`, `POST /orders { holdId }`) and one hold per user and event (unique index). A unit points at its hold (`holdId`) and keeps a copy of the expiry (`heldUntil`), so a claim stays one conditional `UPDATE` on `inventory_units`.
- **Timestamps come from `ClockService`.** Columns are `timestamptz(3)` with no `now()` default and no `@updatedAt`: both would read the real time and ignore the test clock. The app passes `createdAt` / `updatedAt` explicitly.
- **CHECK constraints** that Prisma's schema can't express are appended by hand to the migration (GA capacity, `endsAt > startsAt`, non-negative prices, positive limits, lower-case emails, and "a unit is `HELD` exactly when it has a hold and an expiry"). Prisma Migrate ignores CHECK constraints, so later migrations don't drop them. Cross-table rules (a seat belongs to the unit's section, the section to the event's venue) are enforced by the app.
- Enum values live in `packages/shared` (`ROLES`, `EVENT_CATEGORIES`, `EVENT_STATUSES`, `SECTION_TYPES`, `INVENTORY_STATUSES`, `ORDER_STATUSES`); a unit test checks the Prisma enums match.
- Emails are stored lower-cased (CHECK constraint) rather than using `citext`.

**Seed (C1.2)**

- `apps/api/src/seed/`: named fixtures (`fixtures.ts`) plus 36 Faker-generated events (`generated-events.ts`, fixed Faker seed, curated band-name words so nothing looks like a real artist). `buildSeedData(now)` is a pure function; `seedDatabase(prisma, now)` inserts it in one transaction.
- **IDs:** `seedId(key)` derives a UUIDv7-shaped ID from SHA-256 of a stable key (`venue:riverside-hall`) with a fixed timestamp (2026-01-01), so fixture IDs can be documented and seed rows sort before app-created ones.
- **Dates are relative to the start of the UTC day of "now"** (from `ClockService`), so upcoming events stay upcoming whenever the seed runs, and any run on the same day gives identical data. The determinism test compares a per-table MD5 of every row (`src/testing/integration/data-hash.ts`).
- It refuses to run when venues or events exist (an advisory lock serializes concurrent runs) instead of mixing data sets. Faker is a runtime dependency, because the test API's reset (C1.3) reseeds inside the running API.
- `pnpm db:seed` runs `prisma db seed`, which runs the compiled CLI (`dist/seed/main.js`). Prisma 7's `migrate reset` no longer seeds, so a fresh start is `pnpm db:reset && pnpm db:seed`.

**Admin API (C2.1)**

- `VenuesModule` (`src/venues/`) and `EventsModule` (`src/events/`) hold the admin routes under `/admin/*`; both controllers carry `@Roles('ADMIN')`. The public catalogue (C2.2) adds its own controller to `EventsModule`.
- **Venue layouts are generated:** a seated section is `rows` × `seatsPerRow` (rows lettered from the front, as in the seed, which now shares `rowLabel()` from `src/venues/venue-layout.ts`); a GA section has a capacity. Limits (20 sections, 50 × 100 seats, 5000 GA, 20 000 per venue) keep one request from inserting millions of inventory rows. A layout can be replaced only while no inventory exists at the venue: inventory units reference seats and sections with `onDelete: Restrict`, so "no layout edits after sales" is enforced from the first released batch, not the first sale.
- **One lock per event:** every event change (edit, publish/unpublish/cancel, delete, batch release) runs in a transaction that starts with `SELECT … FOR UPDATE` on the event row (`lockEvent()`). Batch releases also take `FOR SHARE` on the venue row, which layout replacement and venue deletion lock `FOR UPDATE`. So concurrent releases can't release a seat twice or exceed a GA capacity, and a status check can't race a release. The unique `(event_id, seat_id)` index stays as the last line of defence.
- **Rules a schema can't check** (references to other rows, the current time, merged values of a PATCH) answer the same 400 `validation-error` as schema failures, via `validationFailed()` in `src/errors/problem.exception.ts`. State conflicts are 409 with their own problem types (`slug-taken`, `layout-locked`, `event-status-conflict`, …).
- **Slugs** are generated from the name or title (`slugify()` in `packages/shared`) and numbered when taken (`-2`, `-3`); `insertWithSlug()` (`src/infra/slugs.ts`) retries a generated slug on a unique violation, and maps a violation on a client-chosen slug to 409 `slug-taken`.
- **Ticket counts** are one grouped SQL query (`countUnits()`), counting `HELD` units with an expired `heldUntil` as available, matching the lazy hold expiry of C3.1.
- **Pagination** helpers (`PageQuerySchema`, `pageSchema()`, `toPage()`) live in `packages/shared`, so C2.2 reuses the same `page` / `pageSize` / `total` / `totalPages` shape.
- Not in C2.1: editing or deleting batches, and the drop settings (`waitingRoomEnabled`, admission rate), which arrived with C5.1 (§3.4).

**Public catalogue (C2.2)**

- `GET /events`, `GET /events/{slug}` (`CatalogueController` in `EventsModule`) and `GET /venues` (`VenuesController`) are `@Public()`. The query schema (`EventCatalogueQuerySchema`) and its enums (`EVENT_AVAILABILITIES`, `EVENT_SEATINGS`, `CATALOGUE_SORTS`) live in `packages/shared`, so the web list page (C2.3) can parse its URL query with the same rules.
- **One SQL derived table** (`src/events/catalogue-query.ts`) computes each published event's figures at the server clock (available released tickets, price range, seating, availability), so filters, sorts and the count all run in Postgres on the computed columns and pagination stays exact. Prisma's query builder can't filter or sort on aggregates; the raw SQL is built from `Prisma.sql` fragments (parameters only; the sort direction comes from a two-value enum).
- **Availability** is derived, never stored: `SALES_ENDED` once `startsAt` has passed, `SALES_NOT_OPEN` before `salesOpenAt` or the first batch release, then `SOLD_OUT` or `ON_SALE` by released tickets that are neither sold nor in an unexpired hold (lazy hold expiry, as in `countUnits()`). Public figures count released tickets only, unlike the admin counts; the price range covers all tickets so it doesn't move as tickets sell.
- **Seating** comes from the event's tickets (seats, GA places or both), not the venue layout: an event at a mixed venue that only sells the standing floor is `GA`.
- **Defaults:** the list starts at now (`from` defaults to the server clock), so past events need an explicit `from`; `GET /events/{slug}` shows past published events too. Date ranges are half-open (`from` ≤ `startsAt` < `to`).
- **Sorting:** `date`, `price` (lowest ticket price) or `name`, `asc` or `desc`; the start time and `id` tiebreakers stay ascending. Titles compare as `lower(title) COLLATE "C"`, so the order doesn't depend on the database's locale.
- **Search** is `ILIKE '%q%'` on title and performer with `%`, `_` and `\` escaped. Enough for the catalogue's size; full-text search (`tsvector`) is not needed in v1.
- `GET /venues` (venues with a published event) is an addition to the plan: the venue filter of C2.3 needs its choices, and the admin venue list needs the `ADMIN` role.

**Concurrency for "buying the last seat"**

- Seat claims use an atomic conditional update inside a Prisma interactive transaction, e.g. `UPDATE inventory_units SET status='HELD', hold_id=…, held_until=… WHERE id=… AND (status='AVAILABLE' OR held_until < now)`. If 0 rows were affected, the seat is already taken and the API returns 409.
- Order creation re-validates the hold in the same transaction.
- Later (not v1): a bug toggle `RACE_CONDITION_LAST_SEAT` switches to a naive read-then-write path so the race is reproducible.

### 3.2 Seat holds and time

- Holds live in Postgres (a `holds` row, plus `held_until` on each held inventory unit). A hold counts as expired when `held_until < clock.now()`, evaluated lazily on every read and write.
- A BullMQ job scheduler (repeatable job) sweeps expired holds for cleanup only. Correctness never depends on the sweeper (C3.2, see §3.3).
- **Injectable `ClockService`:** all server-side "now" goes through it. In test mode the clock can be frozen, set or advanced through the test API, so hold expiry is testable server-side and not just in the browser (Playwright's clock only covers the browser).
- Default hold duration is 10 minutes, configurable per event.

**Seat map and holds (C3.1)**

- `HoldsModule` (`src/holds/`): `GET /events/{eventId}/seats` (public) and `POST /events/{eventId}/holds`, `GET /holds/current`, `DELETE /holds/{holdId}`. The routes take the event ID (the plan's `:id`), not the slug. The seat map lists every section of the venue (the layout), with a `SeatStatus` per seat (`AVAILABLE`, `HELD`, `SOLD`, `NOT_ON_SALE`) and, per GA section, the claimable places grouped by price. It is not personalized, so it stays cacheable later. It is read in one `REPEATABLE READ` transaction so seats, GA counts and `availability` agree.
- **Expired means `held_until <= now`** (and held means `> now`), matching `countUnits()` and the catalogue SQL.
- **Locking order inside the hold transaction:** (1) `FOR SHARE` on the event row (holds run in parallel, but not with `lockEvent()`'s `FOR UPDATE` of admin changes such as unpublish); (2) a transaction-scoped advisory lock on `hold:<userId>:<eventId>`, so one user's requests for one event run one at a time and "a new hold replaces the old one" needs no unique-violation handling; (3) `SELECT … ORDER BY id FOR UPDATE` on the units that may have to be waited for (the user's previous hold and the requested seats), so concurrent requests take row locks in one global order and can't deadlock; (4) conditional `UPDATE`s that re-check claimability. GA places are picked with `ORDER BY price_cents, id LIMIT n FOR UPDATE SKIP LOCKED` (never waits) and then updated. `DELETE /holds/{id}` takes the same advisory lock and locks its units in ID order too.
- **All or nothing:** every conflict is collected, then one throw rolls back the whole transaction, including the release of the user's previous hold. So a failed request keeps the old hold.
- **GA takes the cheapest places first** (a section can have batches at different prices); hold items are ordered by section, row, seat, then price and ID.
- **409 bodies with data:** `ProblemException` takes extension members (RFC 9457 §3.2) that are spread under the standard ones. `tickets-unavailable` adds `unavailableSeatIds` and `gaShortfalls` (`TicketsUnavailableProblemSchema` in `packages/shared`, registered by `addProblemDetailsResponses()` and referenced by the route's documented 409). `event-not-on-sale` is a plain problem.
- **Validation order:** the body schema (shared `HoldRequestSchema`: 1–20 tickets, no duplicates), 404 unless published, 409 outside the sales window, then 400 for the event's `maxTicketsPerOrder` and for seats or GA sections not at the venue. Seats of the venue that the event doesn't sell (yet) are a 409, like taken seats: they may become available.
- Any logged-in user can hold; checkout (C4.2) will require a verified email.
- **Scenarios:** `ExtraRows` gained `holds` (inserted before inventory units). `hold-about-to-expire` returns a session for its holder (via `TestSessionsService.logIn()`), so UI tests can watch the countdown as the holder. `ga-meetup` splits its Floor into two price batches by post-processing the seed builder's rows. `one-seat-left` was extended with `soldSeats`, and every scenario event now reports `holdDurationSec`, `maxTicketsPerOrder` and `tickets.held`.

**ClockService (C1.1)**

- `ClockService.now()` is **async** (`await clock.now()`): in test mode it reads the clock state from Redis on every call, so a change made through one replica is seen by all of them at once, with no cache to invalidate. With test mode off it returns the real time without touching Redis. If Redis is down in test mode it throws instead of falling back to the real time, since a silently wrong clock would make tests lie.
- State is one Redis hash, `testtix:clock`, with `frozenAt` and/or `offsetMs` (epoch milliseconds). `frozenAt` wins. `advanceBy` is a Lua script that increments whichever field applies, so concurrent advances from different replicas all count.
- `advanceBy` is an integer number of milliseconds (1 to 366 days per call), not an ISO 8601 duration: easier to compute in test code, and no duration parser needed. Moving backwards is only possible by freezing at an earlier time.
- An ESLint rule (`no-restricted-syntax` in `apps/api/eslint.config.js`) bans `new Date()`, `Date()` and `Date.now()` in `apps/api/src` outside `clock.service.ts`, tests and the test harness. `new Date(value)` stays allowed.

### 3.3 Background jobs

| Area  | Decision                                                                                       | Status   |
| ----- | ---------------------------------------------------------------------------------------------- | -------- |
| Queue | BullMQ on Redis (`@nestjs/bullmq`)                                                             | Proposed |
| Jobs  | payment confirmation handling, ticket generation + email, hold sweeper, waiting-room admission | Proposed |

**Worker and hold sweeper (C3.2)**

- `@nestjs/bullmq` 12 (its peer range includes Nest 11) with BullMQ 6. `JobsModule` (`src/jobs/`) sets the shared connection (`REDIS_URL`) and the key prefix `testtix:bull`. Queues and workers open their own Redis connections; the app's `REDIS` client stays separate.
- `WorkerModule` holds every processor and job schedule. The API imports it when `WORKER_IN_PROCESS=true` (the default). With `false`, run the worker as its own process: `node dist/worker.js` (`pnpm --filter @testtix/api start:worker`), an application context (`WorkerAppModule`: config, logs with `service: "worker"`, Postgres, Redis, clock, `WorkerModule`) with no HTTP. It ignores `WORKER_IN_PROCESS`.
- **Hold sweeper:** queue `hold-sweeper`, fed by a BullMQ job scheduler (`upsertJobScheduler`, the successor of repeatable jobs) with ID `sweep-expired-holds`, every `HOLD_SWEEPER_INTERVAL_MS` (default 60 s). Every worker process upserts it on startup, in the background with retries, so a process still starts while Redis is down. `HOLD_SWEEPER_ENABLED=false` removes the scheduler instead, so turning it off also stops a schedule an earlier deployment left in Redis.
- `HoldSweeperService.sweep()` reads expired holds (`expires_at <= now`, server clock) by keyset pagination and releases each one in its own transaction with the holds locking order (event `FOR SHARE` → the user's advisory lock → the hold's units by ID), then frees only the units still pointing at that hold and deletes it. It runs safely next to customers holding, replacing and releasing. The lock helpers live in `src/holds/hold-locks.ts`, shared with `HoldsService`.
- The test harnesses (`createTestApp()`, `createIntegrationApp()`) default to `WORKER_IN_PROCESS=false`, so no sweep runs at a moment a test doesn't expect; the sweeper tests turn it on. `POST /__test/reset` leaves the schedule alone: it holds no shop data, and the next sweep simply finds nothing to do.

Order lifecycle: `PENDING_PAYMENT → PROCESSING → CONFIRMED | FAILED | EXPIRED`. Job processing delay is configurable so the "data appears eventually" scenario can be tuned.

**Orders API (C4.2)**

- `OrdersModule` (`src/orders/`): `POST /orders { holdId }`, `GET /orders/{orderId}`, `GET /orders` (newest first, `id` tiebreaker, `PageQuerySchema`; `when=upcoming|past` since U6). Owner only: other users' orders and holds are 404. A verified email is required to check out (403 `email-not-verified`).
- **One order per hold:** `orders.hold_id` is unique (FK, `ON DELETE SET NULL`). Checking out a hold that already has an order returns it with 200 instead of 201, so double clicks and retries are idempotent without an idempotency key.
- **The order owns the hold.** The tickets stay `HELD` in the hold (no new inventory status), and `orders.expires_at` is the hold's. `deleteHold()` (`src/holds/hold-locks.ts`), which every release, replacement and sweep goes through, first sets the hold's `PENDING_PAYMENT` order to `EXPIRED`. So the hold sweeper is also the orders' sweep, and reads are lazy like holds: an unpaid order past `expiresAt` is shown `EXPIRED` before any sweep (`effectiveStatus()` in `src/orders/order-views.ts`).
- **Locking:** order creation re-validates the hold in one transaction with the holds locking order (event `FOR SHARE` → the user's advisory lock → the hold's units by ID), then re-reads the hold. Concurrent checkouts of one hold serialize on the advisory lock; the second finds the first's order.
- **The provider is called after the commit**, never inside the transaction (no locks or pooled connection held across HTTP). `PaymentsClient` (`src/payments/`) uses `fetch` with `PAYMENTS_TIMEOUT_MS` and the shared contract (`PaymentSessionSchema`), and turns any failure into `PaymentProviderError`; checkout then answers 503 `payment-provider-unavailable` and keeps the order without a session (a CHECK keeps `payment_session_id` and `payment_url` together). Checking out the hold again retries. Two concurrent retries may both create a session; a conditional update keeps the first, and the other is never shown.
- Session request: `returnUrl` is `<WEB_BASE_URL>/orders/<id>` (the C4.5 return page), `webhookUrl` is `PAYMENTS_WEBHOOK_URL` (default `http://host.docker.internal:<PORT>/webhooks/payments`, for the compose provider calling `pnpm dev` on the host), `metadata.orderId` links webhooks to the order. The dev API key default lives in `packages/shared` (`DEV_PAYMENTS_API_KEY`), shared with `apps/fake-payments`.
- **Free orders** (total 0) get no session: the provider's minimum is 1 cent. They are confirmed without a webhook (C4.3, below).
- `retryAfterMs`: `ORDER_POLL_INTERVAL_MS` (default 2000) while `PENDING_PAYMENT` or `PROCESSING`, capped at the time left before `expiresAt` while unpaid; null for final statuses (`FINAL_ORDER_STATUSES` in `packages/shared`).
- Tests: `src/testing/payment-provider-stub.ts` is a small `node:http` stand-in for `POST /sessions` (records requests; answers ok, 503, a bad body or never), used by the client unit test and the orders integration tests via `PAYMENTS_BASE_URL`. The end-to-end run against the real fake-payments container came with C4.3.

**Webhooks and order processing (C4.3)**

- `POST /webhooks/payments` (`PaymentWebhooksController`, `@Public()` + `@SkipCsrf()`): the signature is checked on the **raw body** (the app is created with `rawBody: true`, `APP_OPTIONS` in `app.setup.ts`, shared by `main.ts` and the tests) before the JSON is validated, with `PAYMENTS_WEBHOOK_SECRET` (dev default `DEV_PAYMENTS_WEBHOOK_SECRET` in `packages/shared`, required in production) and a replay window of `PAYMENTS_WEBHOOK_TOLERANCE_SEC` (300) against the real time. Failures are 400 `webhook-signature-invalid` (problem detail says missing, malformed, stale or mismatch). The body is not a Zod DTO, since validation would otherwise run before the signature check; `@ApiBody` documents it.
- **Idempotency:** `payment_events.provider_event_id` is unique. The event is decided and inserted in one transaction; a unique violation (`P2002`, including the concurrent duplicate that waited on the index) is answered 200 `duplicate: true` with the recorded outcome. Every event is kept, with its `outcome` (`PAYMENT_EVENT_OUTCOMES` in `packages/shared`: `APPLIED`, `IGNORED`, `REFUND_DUE`, Prisma enum `PaymentEventOutcome`).
- **Decision** (under the holds locking order, then the order row `FOR UPDATE`): the first result from the order's own session and for its total, for an order that is `PENDING_PAYMENT` and unexpired at the server clock, is `APPLIED`. Any other success is `REFUND_DUE` (late payment after expiry, release or replacement; a success after a failure; an unknown order; another session or amount), except the applied payment reported again under a new event ID (`IGNORED`). Other failures are `IGNORED`. An order expired by the clock but not swept is expired (and its hold freed through `deleteHold()`) in the same transaction. The order view exposes `refundDue` (it has a `REFUND_DUE` event). There is no refund API yet; refunds are a flag for people looking at the data.
- **`PROCESSING` keeps the tickets safe by leaving the hold** (`startProcessing()`, `src/orders/order-transitions.ts`): the order's units become `SOLD` with no hold (allowed by `inventory_units_hold_check`; no new inventory status, so every count and the seat map treat them as sold), the order is `PROCESSING`, and the hold is deleted. Hold release, replacement and the sweeper then never see these units. `FAILED` makes them `AVAILABLE` again; `CONFIRMED` leaves them sold. Trade-off: a declined payment shows its seats as sold for `JOB_PROCESSING_DELAY_MS`, and checking out a used-up hold again answers 404 instead of returning the order.
- **Free orders** go `PENDING_PAYMENT → PROCESSING` inside the checkout transaction (the hold's locks are held there) and get the same job.
- **Job:** queue `order-processing` (`OrderProcessingModule`, in `WorkerModule`), job `finalize` with ID `finalize-<orderId>` (deduplicated while it waits), `delay: JOB_PROCESSING_DELAY_MS` (default 1000; BullMQ delays are real time), 5 attempts with exponential backoff, removed when finished so it can be enqueued again. `OrderProcessingService.finalize()` locks event `FOR SHARE` → units by ID → order, and only acts on `PROCESSING` orders, so it is idempotent. The result comes from the order's `APPLIED` event (or a total of 0), not from the job data.
- **Enqueueing** (`OrderJobs`) is best effort after the commit: a BullMQ `Queue` created on first use on the app's `REDIS` client (no offline queue, so an outage fails fast instead of hanging a webhook; `createTestApp()`, whose Redis is a fake, never creates it). A job scheduler `recover-processing-orders` runs `recover` every minute and re-enqueues `PROCESSING` orders older than the delay plus 60 s (server clock), covering a lost or failed job. A duplicate delivery also re-enqueues its order if it is still `PROCESSING`.
- `JobSchedule` (`src/jobs/job-schedule.ts`) is the shared "upsert the scheduler on startup, retry until Redis answers" base of the hold sweeper and recovery schedules.
- Tests: `payment-webhooks.int.test.ts` signs webhooks itself (`sendWebhook()`, `src/testing/webhooks.ts`) and runs `finalize()` directly (worker off). `checkout-e2e.int.test.ts` runs the API with its worker against the real provider: a container built from `apps/fake-payments/Dockerfile` with Testcontainers (`startFakePayments()`), or the compose service at `TEST_PAYMENTS_URL`; the API listens on a free port on `0.0.0.0`, reached from the container as `host.docker.internal` (`host-gateway` on Linux).

### 3.4 Waiting room (ticket drops)

- Redis sorted set per drop. Users get a queue token and are admitted at a configurable rate (N per second).
- Admitted users get a short-lived admission token that is required to reach the seat map for that event.
- Admin can schedule a drop (`sales_open_at`) and set the admission rate.

**Waiting room API and admission job (C5.1)**

- Drop settings are event fields the admin API sets: `waitingRoomEnabled` (default false), `admissionRatePerSec` (1–1000, default 10) and `admissionTokenTtlSec` (60–3600, default 600), next to `salesOpenAt`. `GET /events/{slug}` exposes `waitingRoomEnabled`.
- `WaitingRoomModule` (`src/waiting-room/`): `POST /events/{eventId}/queue` and `GET /queue/{token}` (session required; other customers' tokens are 404). Statuses `PRE_SALE → WAITING → ADMITTED → EXPIRED` (`QUEUE_STATUSES` in `packages/shared`); `retryAfterMs` is capped at `QUEUE_POLL_INTERVAL_MS` (default 2000) and null for `ADMITTED` / `EXPIRED`.
- **Redis layout** (`QueueStore`, keys `testtix:queue:*`): per event a sorted set of waiting user IDs, a sorted set of admitted user IDs scored by admission expiry, a hash user → "queue token, admission token, joined at", and a meta hash (`nextBatchAt`, admitted count, last rate); globally, token → owner lookups and the set of events with someone waiting. Joining and admitting are Lua scripts, so concurrent joins of one customer get one entry and concurrent admission runs never let a batch in twice. Times are server-clock values passed in; Redis key expiry (real time) is never used, so the test clock rules everything.
- **Order:** the score of a customer who joins before `salesOpenAt` is random in `[0, 2^40)`; later ones get `2^42 + join time`. So pre-sale joiners are let in in a random order (equivalent to shuffling them at the opening), ahead of everyone after, who go in join order. Before the opening `position` is null, since later pre-sale joiners can still land ahead.
- **Admission job:** queue `waiting-room` (`QueueAdmissionModule`, in `WorkerModule`), scheduler `admit-from-waiting-rooms` every `QUEUE_ADMISSION_INTERVAL_MS` (default 1000, real time). Each run reads the clock once and, per event with someone waiting, lets in `rate × batches due`: batch _i_ is due at `nextBatchAt + i` seconds, the first at the opening (or, for an idle queue, at its first joiner's join time). Without anyone waiting the cursor is dropped, so idle time saves up nothing. A frozen clock admits nobody new; `advanceBy` lets the due batches in at once. Events whose waiting room was turned off (or that are no longer published) let everyone in.
- **Gate:** `WaitingRoomService.requireAdmission()` runs in `HoldsController` before the seat map and hold creation: for a published event with a waiting room it needs `X-Admission-Token` with an unexpired admission to that event (403 `queue-required`). The seat map is public, so it doesn't check whose token it is; holds do. Holds, orders and checkout after that don't need the token. It is a check before the service's transaction (one indexed event read plus Redis), so no locks are held across Redis.
- **Rejoining** after the admission expired replaces the entry (new tokens at the back of the queue); joining while waiting or admitted returns the entry (200).
- **Metrics** (`QueueMetrics`): `testtix_waiting_room_queue_length`, `testtix_waiting_room_admitted_total` and `testtix_waiting_room_admission_rate` with an `event_id` label, read from Redis at scrape time (one read per scrape), so every API replica reports the same values wherever the job runs.
- `POST /__test/reset` empties the waiting rooms (`QueueStore.clear()`, after the data swap). Redis errors while Redis is down become 503 in the waiting-room paths.
- Tests: `waiting-room.int.test.ts` runs the job body (`QueueAdmissionService.admit()`) directly with a frozen clock (worker off), plus one run with the worker on.

**Web waiting room (C5.2)**

- Route `/events/:slug/queue` (`WaitingRoomPage`, behind `RequireAuth`). The queue entry is one TanStack query per event (`queueQueries.entry()`, key `['queue', eventId]`): its first fetch is `POST /events/{eventId}/queue` (idempotent, so a reload or a second tab picks the entry up), later fetches `GET /queue/{token}`, polled with `refetchInterval` = the last `retryAfterMs`. A 404 token joins again; `EXPIRED` stays until the customer presses "Join the queue again". No token is kept in browser storage: after a reload the join answers the current entry, admission included.
- The seat map page reads the same query through `useAdmission(event)`: for a drop it needs `ADMITTED`, else it redirects to the waiting room. The admission token is part of the seat map's query key and goes in `X-Admission-Token` on the map and the hold. A 403 `queue-required` (or the admission's countdown reaching 0:00 by the browser clock) refetches the event and the entry before the query fails (`recheckAdmission()`), so the page follows the API's verdict and never bounces between the two pages on clock skew.
- Countdowns (pre-sale, the admission) use `useCountdown()`, i.e. the browser clock, like the hold timer.
- The admin event form sets `waitingRoomEnabled`, `admissionRatePerSec` and `admissionTokenTtlSec`; the checkbox is always sent so an edit can turn it off.

### 3.5 Real-time updates

- **Polling for v1**, for queue position and order status: `GET` endpoints with a `retryAfterMs` hint. It is the most testable option and fits the "polling vs. fixed waits" demo.
- SSE may be added later as a second exercise.

### 3.6 Payments (`apps/fake-payments`)

- A small separate service that imitates a hosted payment provider: a redirect to a payment page, then an asynchronous webhook back to the API.
- Behaviour is driven by test card numbers (like Stripe's test cards): success, decline, insufficient funds, timeout/no webhook, delayed webhook, duplicate webhook.
- Webhooks are signed (HMAC), so the API verifies signatures and handles them idempotently.
- Real providers are out of scope. This keeps payment behaviour deterministic, with no external dependency.
- Implemented in C4.1 (NestJS on Fastify, like the API). Sessions and pending webhook deliveries are **in memory**: the provider is a test double, so a restart forgetting them is acceptable. The page is server-rendered HTML that works without JavaScript; a small same-origin script (`/assets/pay.js`, CSP `script-src 'self'`) only formats the card fields as they are typed (card number in groups of four, `MM/YY` with the slash added after the month, 3-digit security code).
- `POST /sessions` and `GET /sessions/:id` need `Authorization: Bearer <PAYMENTS_API_KEY>`, like a real provider's secret key; without it anyone could make the service POST to any URL. Webhook signature: `X-Payments-Signature: v1=<hex HMAC-SHA256 of "<timestamp>.<body>">` with `X-Payments-Timestamp` (Unix seconds), re-signed on every attempt; retries back off exponentially without jitter, so they are predictable. The contract (schemas, header names) is in `packages/shared/src/payments.ts`.
- The receiver (API, C4.3) checks the replay window against the **real** time (`ClockService.realNow()`), not the controllable test clock: the provider's timestamps are real, so moving the API clock would otherwise reject every webhook.
- Its Dockerfile was written in C4.1 (compose runs it locally); C6.1 added the api and web images (§6).

### 3.7 Email

- Nodemailer over SMTP, sent to **Mailpit** locally and in the demo environment.
- Emails: account verification, order confirmation, e-ticket.
- **E-ticket [Decided]:** QR code in the email body **and** a PDF ticket attachment (one page per ticket, with QR, event, seat and order ID). QR via `qrcode`, PDF via `pdfkit`.
- Templates use Handlebars, with plain-text and HTML parts.

**Implementation notes (C1.5)**

- `MailModule` (`apps/api/src/mail/`): `MailService.send({ to, template, data })` renders and sends over SMTP with Nodemailer (`SMTP_URL`, a new connection per message, 10 s timeouts). Templates are typed: `MailTemplateData` lists each email and its variables.
- Templates live in `apps/api/templates/mail/` (`<name>.html.hbs`, `<name>.text.hbs`, plus a `layout.*.hbs` for each part), outside `src` so `src/` and `dist/` find them at the same relative path. They compile at startup in strict mode (a missing variable throws), HTML parts escape values and text parts don't. Prettier ignores `*.hbs`: its Handlebars formatter reflows the text parts.
- The verification email is sent from the request: it waits for SMTP to accept the message. The e-ticket email is sent from a BullMQ job (C4.4, below). The `Date` header comes from `ClockService`.
- Verification links: one `email_verification_tokens` row per user (upserted, so a resend replaces the link and concurrent resends can't collide). Like sessions, the link carries 32 random bytes and the table stores their SHA-256. A used link stays valid as a no-op (people click twice) until replaced. Expiry is `EMAIL_VERIFICATION_TTL_HOURS` (default 24) on the server clock.
- Registration writes the user and the token in one transaction, then sends the email. A send failure is logged and doesn't fail the registration (the user can resend); a failed resend answers 503.
- `POST /auth/verify-email` is public (the link may open in another browser) but needs CSRF. `POST /auth/verify-email/resend` needs a session, so it can't be used to send email to arbitrary addresses. Per-user resend limits come with C5.3.
- New problem codes: `VERIFICATION_TOKEN_INVALID`, `VERIFICATION_TOKEN_EXPIRED` (both 400, so the web app can offer a resend for the second), `EMAIL_ALREADY_VERIFIED` (409).
- Integration tests: the harness starts Mailpit with Testcontainers (or uses `TEST_SMTP_URL` + `TEST_MAILPIT_URL`), and `waitForEmail(to, subject)` polls Mailpit's API. Mailpit is never emptied, so tests use unique recipients.

**Implementation notes (C4.4)**

- One email, **"Your tickets for {event title}"** (template `order-confirmed`), is both the order confirmation and the e-ticket: the plan's two emails would carry the same content twice. HTML and text parts, each ticket's QR as an inline PNG (`Content-ID: qr-<ticket id>@testtix`, `cid:` in the HTML), and one PDF attachment for the order. `MailService.send()` takes `attachments` (inline when a `cid` is given). Subjects can use the template data.
- **Tickets are issued in `OrderProcessingService.finalize()`**, in the transaction that confirms the order (`issueTickets()`, `src/tickets/`): a `CONFIRMED` order always has its tickets, and the job stays idempotent (`tickets.order_item_id` is unique, and `finalize()` only acts on `PROCESSING` orders). Codes are 128 random bits, base64url (`newTicketCode()`); the QR encodes the code only.
- **The email is its own job** (`send-tickets`, on the order processing queue, job ID per order), enqueued after the confirmation commits, so SMTP trouble never undoes or repeats a confirmation. `orders.tickets_emailed_at` records that it went out; the recovery job (every minute) enqueues it for `CONFIRMED` orders without it 60 s after confirmation (server clock). Delivery is at least once: the column is set after SMTP accepts the message. Scenario orders are created with the column set, so they never send email.
- PDFs: `pdfkit` with the built-in Helvetica (no font files to ship), one A4 page per ticket (QR, code, event, time in the venue's zone, venue, seat or "General admission – {section}", price, order ID), dated by the server clock, so the same input gives the same bytes. Helvetica covers WinAnsi only; `pdfText()` drops accents it can't show and prints other characters as "?". Embedding a Unicode font is the fix if that ever matters.
- `GET /tickets/{ticketId}/pdf` (owner only, 404 otherwise) renders the same page on request; nothing is stored. Order items carry `ticket: { id, code } | null`.
- Tests decode QR codes with `jsqr` + `pngjs` and read PDFs with `pdf-lib` (dev dependencies; `src/testing/documents.ts`), including the QR images inside the PDF.

### 3.8 Auth and roles

| Area          | Decision                                                                                                           | Status   |
| ------------- | ------------------------------------------------------------------------------------------------------------------ | -------- |
| Login         | Email + password, hashed with argon2                                                                               | Proposed |
| Session       | HttpOnly, SameSite=Lax session cookie; sessions stored in Postgres                                                 | Proposed |
| Roles         | `CUSTOMER`, `ADMIN` (guards via Nest decorators)                                                                   | Proposed |
| CSRF          | Double-submit token for state-changing requests                                                                    | Proposed |
| Test shortcut | In test mode: `POST /__test/sessions` creates a user with a role and returns a session cookie, for API-based setup | Proposed |

**Implementation notes (C1.4)**

- Hashing: `@node-rs/argon2` (argon2id, library defaults 19 MiB / t=2 / p=1, the OWASP baseline). It ships prebuilt binaries as optional dependencies, so there is no install script for pnpm to block. `PasswordService.verify` never throws: an unknown email or a hash that doesn't parse (`!locked`) is checked against a dummy hash and answers like a wrong password, in about the same time.
- Sessions: `@fastify/cookie` parses and sets cookies. The cookie holds 32 random bytes (base64url); `sessions.token_hash` stores their SHA-256. Expiry is an idle timeout (`SESSION_TTL_HOURS`, default 168) from `ClockService`, moved forward at most once a minute, and the cookie's lifetime is `Max-Age`, never `Expires` (an absolute date from a frozen test clock would confuse browsers). `Secure` comes from `COOKIE_SECURE`, default on only in production.
- Guards: `AuthModule` registers two global guards. `AuthGuard` denies by default: routes without `@Public()` need a valid session (401), `@Roles(...)` routes a matching role (403). It loads the user on every request. `CsrfGuard` then checks the double-submit token (`X-CSRF-Token` header equal to the `testtix_csrf` cookie, compared in constant time) on every POST, PUT, PATCH and DELETE, anonymous ones included (login CSRF), except routes marked `@SkipCsrf()`. Test API controllers use `@TestApiController(path)`, which applies `@Public()` and `@SkipCsrf()`.
- The CSRF token is not bound to the session (plain double-submit, no server secret): enough on the demo, where no sibling subdomain can plant cookies. The demo's sibling hosts (C6.3: `api.`, `pay.`, `mail.`) serve only TestTix's own code and a script-free Mailpit; revisit with a signed token or a `__Host-` prefix if anything else ever shares the parent domain.
- OpenAPI: `@Public()` and `@SkipCsrf()` also leave `x-testtix-*` markers on operations; `addAuthDocs` turns them into the `session` cookie security requirement plus a 401, and the `X-CSRF-Token` header plus a 403, then removes the markers. The spec documents exactly what the guards enforce.
- Every 401 carries a `WWW-Authenticate` challenge (`ProblemDetailsFilter` adds `Session realm="testtix"` unless a guard set its own, like `TestKey`). New problem codes: `INVALID_CREDENTIALS`, `EMAIL_ALREADY_REGISTERED` (with a field error on `email`), `CSRF_TOKEN_INVALID`.
- The baseline seed has three accounts (admin, customer, unverified customer). Their argon2 hashes are constants with a fixed salt, so the seed stays deterministic; a unit test checks each matches its documented password.
- Login, registration and email verification share the `auth` rate-limit group, and verification resends have a per-user limit (C5.3, see §6).

**Implementation notes (C7.1, account changes)**

- `AccountModule` (`src/account/`) serves `/account`: `GET`, `PATCH` (name only), `PUT /account/password`, and the email change (`POST` / `DELETE /account/email-change`, public `POST /account/email-change/confirm`). `GET /account` is separate from `GET /auth/me`, so the per-request session lookup stays unchanged.
- An email change is pending until the link sent to the new address is opened: the old address stays the login and stays verified, so a typo can't lock anyone out, and a pending address isn't claimed (the unique index decides on confirmation, 409 when someone took it meanwhile). Requests live in their own table `email_change_requests` (one per user, replaced by a new request, `used_at` for idempotent second clicks), not in `email_verification_tokens`, so a verification resend and an email change don't replace each other's links. Confirming marks the new address verified and deletes the user's verification token.
- The link reuses `EMAIL_VERIFICATION_TTL_HOURS` and the `verification-token-invalid` / `-expired` problem types (with email-change wording in `detail`), so there is no new env var or link error code. New codes: `CURRENT_PASSWORD_WRONG` (400, not 401, which clients read as "logged out") and `ACCOUNT_LOCKED`.
- Password and email changes need the current password. A password change ends the user's other sessions in the same transaction; the current session stays.
- Seeded accounts (`isSeededUser()`, by their stable seed IDs) can't change their password or email (403 `account-locked`) in every environment: their passwords are public on the login page, so on the shared demo anyone could otherwise lock everyone out until the nightly reset. One rule everywhere keeps local runs, CI and the demo alike.
- Notices (`password-changed`, `email-changed` to the old address) are best effort, like the registration email: the change has happened either way. The confirmation link must arrive, so a failed send is a 503 and leaves nothing pending.
- Token helpers (`newToken()`, `hashToken()`, `TOKEN_PATTERN`) moved to `src/auth/tokens.ts`, shared by sessions, verification and email-change links.

**Implementation notes (C7.3, password reset)**

- `PasswordResetService` (`src/auth/password-reset.service.ts`) serves the public `POST /auth/password-reset` (`{ email }`) and `POST /auth/password-reset/confirm` (`{ token, newPassword }`). Links live in their own table `password_reset_tokens` (one per user, replaced by a new request), shaped like `email_verification_tokens`, so a reset, a verification resend and an email change never replace each other's links.
- No account enumeration: the request is always a 202 with no body, and the email is sent **after** the response (not awaited; failures are logged), so neither the answer nor its timing depends on the address. That trades the email change's 503 for silence; a user who gets no email asks again. Pending sends are tracked and awaited in `beforeApplicationShutdown()` (before the mail transport closes); tests wait with `idle()`.
- A reset link works **once** (`used_at` set in the confirming transaction, conditional on `used_at IS NULL`): unlike a verification link, a second use would set a password, so it is a 400 `verification-token-invalid`, not a no-op. Expiry is its own, shorter `PASSWORD_RESET_TTL_MINUTES` (default 60) on the server clock. Link errors reuse the verification problem types, as C7.1 did.
- Confirming ends **every** session of the user (and clears the request's session cookie): there is no current session to keep, and the person resetting may not be the one logged in. No auto-login: the web app sends the user to the login page. Opening the link proves the address, so it also verifies an unverified email (deleting the verification token) and cancels a pending email change; then a best-effort `password-changed` notice (`byResetLink: true`).
- Seeded accounts get no link but an explanatory email (`password-reset-unavailable`), so a tester on the shared demo isn't left waiting; `reset()` also asserts `assertCredentialsUnlocked()` (moved to `src/account/locked-accounts.ts`). Accounts without a usable hash (`!locked` scenario buyers, `PasswordService.isUsableHash()`) get nothing, so they stay impossible to log in as.
- Rate limits: both routes are in `auth`; the request is also in a new client-scoped group `passwordReset` (`RATE_LIMIT_PASSWORD_RESET`, default `5/15m`). A per-user limit (like `verificationResend`) isn't possible without a session.

---

## 4. Testability features

Enabled when `TESTTIX_TEST_MODE=true`.

**Hosted demo [Decided]: test API enabled in v1.** The public demo runs with test mode on.

**Access on the hosted demo [Proposed]:** the demo is shared, so `reset` and `clock` affect every user at once (one person freezing time or wiping data breaks everyone else's session). For that reason:

- `POST /__test/reset` and `POST /__test/clock` require a secret `X-Test-Key` header on the hosted demo. They stay open locally.
- `POST /__test/seed/{scenario}` and `POST /__test/sessions` stay open to everyone. They only _add_ data, so they're safe on a shared instance.
- Test API calls are rate limited separately and logged.

**Test API (`/__test/*`)**

- `POST /__test/reset`: truncate and reseed (deterministic).
- `POST /__test/seed/{scenario}`: load named scenarios, e.g. `sold-out-event`, `one-seat-left`, `drop-in-5-min`.
- `POST /__test/clock` with `{ freezeAt | advanceBy | reset }`.
- `POST /__test/sessions`: see Auth.

**Implementation notes (C1.1)**

- The test API is `TestApiModule` (`apps/api/src/test-api/`). `AppModule` imports it only in test mode, so outside test mode `/__test/*` is a plain 404 and none of its code runs.
- `TESTTIX_TEST_MODE` accepts only `true` or `false`. `TEST_API_KEY` must be at least 16 characters; `TestKeyGuard` compares SHA-256 digests with `timingSafeEqual` and sends `WWW-Authenticate: TestKey realm="test-api"` with its 401, as RFC 9110 requires. Endpoints opt in with `@RequiresTestKey()`, which also documents the header and the 401.
- The committed `openapi.json` is exported with test mode on, so it documents the test API (tag `test`). A server with test mode off serves a spec without those paths.

**Implementation notes (C1.3)**

- `POST /__test/reset` resets the clock first (or freezes it at an optional `freezeAt`), then truncates every table except `_prisma_migrations` and inserts the baseline seed for the clock's UTC day, all in **one transaction** (`resetAndSeedDatabase`). Other requests never see an empty database, a failure changes nothing, and the seed's advisory lock serializes concurrent resets and seeds. The body is optional, so `curl -X POST …/__test/reset` works; the optional `freezeAt` makes a reset fully reproducible (identical data hash). It also empties the waiting rooms (C5.1) and clears the rate-limit counters (C5.3); Redis state of later chunks is cleared in `TestResetService` too.
- `POST /__test/seed/{scenario}` is **one route per scenario** (not a path parameter), so each documents its own response in OpenAPI and an unknown name is a plain 404. Scenarios are pure builders (`src/test-api/scenarios/scenarios.ts`) that reuse the seed's `buildCatalogue` and return the rows plus the response body; the service inserts the rows in one transaction.
- Scenarios are additive and isolated: each run creates its own small venue, events and buyer, with random UUIDv7 IDs (`uuidv7(now)`, timestamp from `ClockService`) and a random 8-hex suffix in every slug, title and email. They don't depend on the baseline, so they also work on an empty database.
- Sold inventory is backed by real data, as checkout will create it (C4): `CONFIRMED` orders of a scenario buyer (at most `maxTicketsPerOrder` items each), one order item and one ticket per unit. Buyers have the password hash `!locked`, which is not an argon2 hash, so nobody can log in as them; C1.4's login must treat a hash that doesn't parse as a wrong password, not a 500.
- C5.3: `/__test/*` has its own rate-limit group (`testApi`, instead of `default`) and one audit log line per call (`TestApiAudit`, see §6).

**Intentional bugs [Decided]: none in v1.** The first version ships bug-free. Bug toggles (with a `GET/PUT /__test/bugs` endpoint) or versioned buggy deployments come in a later version. Candidate bugs for that version:

- `RACE_CONDITION_LAST_SEAT`: no atomic seat claim.
- `NONDETERMINISTIC_EVENT_ORDER`: no tiebreaker in event list sort.
- `HOLD_TIMER_CLIENT_ONLY`: server does not enforce hold expiry.
- `DUPLICATE_WEBHOOK_DOUBLE_CHARGE`: webhook handler is not idempotent.
- `SEAT_MAP_A11Y_BROKEN`: colour-only seat states, missing labels, no keyboard nav.
- `PAGINATION_OFF_BY_ONE`.

**Data isolation**

- Every test can create its own events and ticket batches through the admin API, so tests don't share mutable fixtures.
- Default sort orders always have a stable tiebreaker.

---

## 5. In-repo tests

| Layer                            | Tooling                                                                 | Status   |
| -------------------------------- | ----------------------------------------------------------------------- | -------- |
| Unit (web + api)                 | Vitest (with `unplugin-swc` for Nest decorators)                        | Proposed |
| Component (web)                  | Vitest + React Testing Library + MSW                                    | Proposed |
| API integration                  | Vitest + Supertest against a real Postgres and Redis via Testcontainers | Proposed |
| Accessibility smoke (components) | `vitest-axe`                                                            | Proposed |

**Integration harness (C0.5)**

- Unit and integration tests are two Vitest projects in `apps/api/vitest.config.ts`. Integration test files are named `*.int.test.ts`; `pnpm test` runs unit tests only, `pnpm test:integration` runs the integration ones.
- The global setup uses `TEST_DATABASE_URL` / `TEST_REDIS_URL` when set and starts a Testcontainers container for each one that isn't, with the image tags read from `docker/compose.yml`. It then runs `prisma migrate deploy`.
- Before each test file, every table except `_prisma_migrations` is truncated and the Redis database is flushed. Files therefore run one at a time (`fileParallelism: false`). If that gets slow, the next step is one database per Vitest worker.
- Because the data is wiped, the harness refuses a `TEST_DATABASE_URL` whose database isn't named `test` or `*_test`, and a `TEST_REDIS_URL` that selects Redis database 0.
- Tests boot the real app with `createIntegrationApp()` and call it with Supertest. CI runs the integration job after lint, typecheck and unit tests, with Testcontainers.

The OpenAPI spec is published as a CI artifact and with each release, so the external test repo can generate clients or contract checks.

---

## 6. Running, hosting, CI

| Area               | Decision                                                                                                                                                                                                                     | Status   |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Local dev          | Docker Compose: postgres, redis, mailpit, fake-payments; api and web run via `pnpm dev`, or fully containerised with the `full` profile                                                                                      | Decided  |
| Observability      | Optional compose profile `observability`: Prometheus + Grafana with a "ticket drop" dashboard for k6 runs                                                                                                                    | Proposed |
| Images             | Multi-stage Dockerfiles; images pushed to GHCR, tagged by semver and commit SHA                                                                                                                                              | Decided  |
| Hosted demo        | Single VPS (Contabo Cloud VPS 4, 4 vCPU / 8 GB) running Docker Compose behind Caddy (automatic TLS); nightly data reset. Deployed by GitHub Actions over SSH; see C6.3 notes                                                 | Proposed |
| Performance runs   | **Both** local/compose and the hosted demo                                                                                                                                                                                   | Decided  |
| Hosted demo sizing | VPS sized for ticket-drop scenarios (start at ~4 vCPU / 8 GB, adjust from first k6 baselines); API horizontally scalable within compose (`api` replicas behind Caddy)                                                        | Proposed |
| Rate limiting      | `@nestjs/throttler` with Redis storage; limits configurable via env. Authorised load runs send a secret `X-Load-Test-Key` header that lifts limits, so the public demo stays protected from anonymous load                   | Proposed |
| Load-run hygiene   | Hosted load runs use dedicated seeded events and are followed by `POST /__test/reset`; run them outside peak hours                                                                                                           | Proposed |
| CI                 | GitHub Actions: lint → typecheck → unit → integration → build images → push on `main`; releases tag the tested images (C6.4)                                                                                                 | Decided  |
| Cross-repo         | On release, send a `repository_dispatch` (`testtix-release`, with the image tag) to the tests repo to run e2e against the new images                                                                                         | Decided  |
| Versioning         | Semver git tags and a changelog per release, from Conventional Commits by release-please; one version for the whole repo                                                                                                     | Decided  |
| Security headers   | Set where each response is made: the web image's Caddy (strict CSP of `'self'` only, no `'unsafe-inline'` or `'unsafe-eval'`), the API in `configureApp()`, the payment page itself; HSTS only at the demo's TLS edge (C6.5) | Proposed |
| Dependency audit   | `pnpm audit --audit-level high` in CI (its own job, not a `publish` prerequisite); vulnerable transitive versions are fixed with `pnpm.overrides` until upstream catches up (C6.5)                                           | Proposed |

**Implementation notes (dark theme, post v1)**

- **One set of classes for both themes.** Components keep their light-mode Tailwind classes; `apps/web/src/theme/dark-palette.css` redefines every palette colour the app uses as `light-dark(<Tailwind's value>, <dark value>)`, and `color-scheme` on `<html>` picks the side (`light dark` for System, or `data-theme`'s value). The alternative, a `dark:` twin on several hundred classes in ~50 files, would double every colour decision and drift. Tailwind's `dark:` variant is redefined to follow the same choice, for the rare exception (the admin dialog's backdrop).
- **Dark values are computed, not picked.** Each dark colour has the WCAG contrast against the dark page colour that the light colour has against white (hue from the step, chroma from its mirror step), so every text/background pairing that passes in light mode passes in dark mode too. `dark-palette.test.ts` generates the file from Tailwind's `theme.css` and the hues the code uses, and fails when the committed file differs (`vitest -u` rewrites it). Checked with axe-core's `color-contrast` in Chrome: events, event detail, seat map, register with errors, admin events, in both themes.
- **No flash.** `public/theme-init.js`, a classic script in `<head>` (CSP allows it: same origin), sets `data-theme` from `localStorage` before the first paint; the bundle is a module script and would run too late. `src/theme/theme.ts` owns the choice after that (the header's theme menu, `ThemeMenu`; other tabs via `storage` events).

**Implementation notes (UI restyle, U1)**

- **Look: "departure board"** (option E of the UI proposal): neutral-900 ink on a stone-100 page, yellow-400 as the one highlight, square corners (no `rounded` except `rounded-full`), IBM Plex Sans for text and IBM Plex Mono for labels, actions and figures. Greys are Tailwind's `neutral`; `slate` is no longer used.
- **Shared primitives** live in `apps/web/src/ui/`: `buttonClass(variant, size)` and the other class strings in `styles.ts` (`TEXT_LINK_CLASS`, `EYEBROW_CLASS`, `CARD_CLASS`, `PANEL_CLASS`, `NAV_LINK_CLASS`, `MENU_ITEM_CLASS`, `SKELETON_CLASS`), plus `Button` / `ButtonLink` / `TextLink`, `Badge` (tones `success`, `danger`, `warning`, `neutral`, `info`) and `Skeleton`. Pages use these instead of their own class strings; elements that can't be one of the components (a React Aria `Button`, an `<a download>`) take the class strings.
- **Fonts are self-hosted** for the CSP: Fontsource packages (`@fontsource/ibm-plex-sans`, `@fontsource/ibm-plex-mono`), latin subsets only, imported by `src/ui/fonts.ts`; Vite bundles the `woff2` files into `/assets`. `--font-sans` / `--font-mono` in `index.css` fall back to system fonts while they load.
- **Dark bars** (the site header) carry `.on-dark`, which turns the focus ring yellow. Since U8 it also gives the bar its colours and keeps it dark in the dark theme (see the U8 notes).
- **Dark palette:** `neutral` colours are `oklch(… 0 none)` in Tailwind's theme, so `dark-palette.ts` reads a `none` hue as 0.

**Implementation notes (hold indicator, U2)**

- **Which hold:** your most recent unexpired one, from `GET /holds/current` without `eventId` (an API feature since C3.1), so the header needs no event. A customer with holds on two events sees the newer one; when it goes, the next takes its place.
- **One API addition:** holds carry `event: { slug, title }` (`HoldEvent`), since the pill links to `/events/:slug/checkout` and there is no event lookup by ID. Additive, so existing clients are unaffected; the UI proposal had assumed no API changes.
- **Staying in step without call-site changes:** `followHoldChanges()` (`src/seats/queries.ts`) watches the query cache and refetches `latestHold()` when a `currentHold(eventId)` query gets a newer hold or loses the latest one, and when an order for the latest hold's event is past `PENDING_PAYMENT`. Other tabs are caught on window focus (`staleTime: 0`).
- **Expiry:** the countdown is the browser clock (`useCountdown()`), as elsewhere. An expired pill is hidden at once and stays hidden even if a refetch still returns the hold (browser clock ahead of the server's), so it can't refetch in a loop.
- **Warning:** a 2-minute message in an `aria-live="polite"` region (not `role="status"`, which pages own), once per hold, when the countdown crosses 2:00 (`useOnCrossing()`, which `useCountdown()`'s last-minute callback now uses too). The pill's name is an `aria-label` that starts with its visible text, so it doesn't depend on how a tool joins hidden text.
- **Phones:** the header already overflowed at 375 px with a typical name, so below `sm` the logo shows only its mark (its name is still "TestTix home"), the account name truncates at 6 rem, and the bar may wrap instead of overflowing (checked at 375 and 320 px).

**Implementation notes (mobile event list, U3)**

- **Disclosure without a URL parameter:** below `md`, "Search" and "Sort by" show and the other six fields sit behind a "Filters (n)" button (`aria-expanded`, `md:hidden`); the panel is `hidden md:flex`, so from `md` up nothing changes. Its open state is component state: the URL keeps holding every filter value, and the plan ruled out query changes. It starts open when the link's date range is invalid, so the error is in view. A native `<details>` was not used because its content can't be forced open at `md` with CSS in every browser.
- **Chips:** `ActiveFilters` lists the search and filters in effect, in the form's order, at every width, with "Clear filters" (moved from the form, same name). Labels come from `activeFilters()` in `list-params.ts` (venue names from the cached `GET /venues`, the slug until then). Each chip's name is an `aria-label`, "Remove " + its visible text, since jsdom drops the space in a visually hidden prefix. After a removal, focus moves to the chip that takes its place, then the one before, then the "Results" heading.

**Implementation notes (mobile seat map, U4)**

- **Breakpoint `lg`, not `md`:** the proposal put the bottom bar below `md`, but the summary only moves beside the map at `lg`, so between 768 and 1023 px it was still below the map. The bar is used wherever that is true.
- **One summary, two layouts:** below `lg` the "Your selection" region itself is fixed to the bottom (`fixed … lg:static`), with its details behind a "Selection details" toggle (`hidden lg:flex`, like U3's filters). A separate bar would have meant a second "Hold seats" button, which a Playwright locator in strict mode can't tell apart. Only the selection gets the bar; the hold panel stays in the page, and the header pill (U2) already shows a hold everywhere.
- **Not covering the focus:** `useStickyBarHeight()` (`src/ui/sticky-bar.ts`) keeps `--sticky-bar-height` on `<html>` equal to the bar (ResizeObserver; CSSOM, so the CSP allows it). Below `lg`, `index.css` uses it as `scroll-padding-bottom`, and a spacer of that height keeps the page's end above the bar.
- **Held by you:** a seat state of the page (`HELD_BY_YOU`), set where the map says `HELD` and the seat is in `currentHold(eventId)`; the API's statuses are the same for everyone. Its name ends in "held by you", so the old name ("…, held") is a prefix of the new one.
- **Scroll cue:** `useHorizontalOverflow()` (`src/seats/overflow.ts`) measures the grid's scroll box on mount, on scroll and on resize; the hint and the fades are `aria-hidden`. 32 px seats use Tailwind's `pointer-coarse:` variant.
- **Venue plan:** not in U4. Sections placed around the stage would need layout coordinates in the venue model, an API change (an open question of the proposal).

**Implementation notes (purchase flow, U5)**

- **Purchase steps:** `PurchaseSteps` (`src/orders/`) is an `<ol>` named "Purchase steps" on the seat map, checkout and order pages, the current step `aria-current="step"`, earlier ones with a hidden ", done". The steps aren't links (each page already has its way back). A free purchase leaves out "Pay" (all prices $0.00 on the seat map, a $0.00 total later), since it never sees the payment page. The order page shows "Pay" for `PENDING_PAYMENT` and `PROCESSING`, "Tickets" for `CONFIRMED`, and nothing for `FAILED` / `EXPIRED`; the checkout only while there is a hold to check out.
- **"Starts in …":** `formatStartsIn()` by the browser clock: minutes (rounded up) and hours (rounded down) in the last 24 hours, then calendar days in the venue's time zone ("tomorrow", "in 9 days"), via `Intl.RelativeTimeFormat`; then "Happening now" and "Ended". `useEventClock()` re-renders on each whole minute with one `setTimeout`, like `useCountdown()`, so faked clocks drive it.
- **"Sales open"** is listed only while the event is `SALES_NOT_OPEN` and `salesOpenAt` is still ahead by the browser clock: an event that is past its opening but has no released tickets yet (also `SALES_NOT_OPEN`) would otherwise show a date in the past.
- **QR codes in the browser:** the API has no QR endpoint, and the proposal ruled out API changes, so the order page encodes the ticket code itself with the same `qrcode` 1.5.4 and settings as the PDF (level M, 4-module quiet zone). `ticketQrSvg()` turns the module matrix into one SVG path that React renders, so nothing touches `innerHTML` or inline styles (CSP). It stays black on white in the dark theme (`fill-black`, `fill-[#fff]` aren't in the dark palette) so scanners read it. A unit test decodes the path with `jsqr`. The bundle grows by 27 kB (10.6 kB gzipped).

**Implementation notes (navigation and home page, U6)**

- **An API change, by exception:** the proposal said U1–U6 need no API changes, but `GET /orders` only paged through every order, newest first, so a page-by-page Upcoming / Past split would have put upcoming orders on page 2 behind past ones. `GET /orders` gained an optional `when=upcoming|past` (`ORDER_TIMEFRAMES` in `packages/shared`): by the event's `endsAt` at the server clock, upcoming sorted by `startsAt` ascending and past descending, then `createdAt` and `id` descending. Without `when` it is unchanged, so existing clients keep working. The web always sends `when`.
- **Orders page:** the view is the URL (`/orders` upcoming, `?when=past` past, `page` kept per view) and switches with links in a `navigation` named "Orders" with `aria-current="page"`, not ARIA tabs, since each view is its own page with its own address and pagination.
- **"My tickets"** sits in the main navigation for logged-in users only (from `useSession()`, so it doesn't flash for visitors) and is a `NavLink` without `end`, current on order pages too. "Your orders" stays in the account menu.
- **Home page (option E):** the hero is split into text and a yellow panel with a search (`role="search"`, which opens `/events?q=…` through `toSearchParams()`) and "Jump to" links: "Today" (`from` = `to` = the browser's day, `toDay()`) and the three categories. "On sale now" is a table (`EventBoard`, `src/catalogue/`), like a departure board; below about 45rem it scrolls sideways in its box, as the orders table does. Each row's "Starts in …" uses U5's `formatStartsIn()` / `useEventClock()`, highlighted within 24 hours. The action link goes to the seat map page (the catalogue summary doesn't say whether an event is a drop; the seat map page sends drops to their waiting room) and is named "Choose seats: <title>", so the three rows' links differ. The mockup's "Tonight" shortcut is "Today", since the filter covers the whole day. Arrows are `aria-hidden`, so names don't change. `EventCard` stays as the event list's card.

**Implementation notes (admin overview, U7)**

- **`/admin` is an overview** (`AdminDashboardPage`) instead of a redirect: published events that haven't ended, soonest first, with each event's tickets, available, held and sold (`TicketCounts`, every batch), and the whole percent sold rounded down (`soldPercent()`), so 100% means sold out. "Overview" leads the "Admin" navigation (`NavLink end`). The counts refetch every 15 seconds (`refetchInterval`, paused in background tabs); a failed refresh keeps the last data with an alert. No aggregate endpoint: totals across events would need one, so the page shows per-event figures only, paged like the event list.
- **An API change, as in U6:** `GET /admin/events` only paged through every event by start time, so upcoming events would have sat behind past ones. It gained an optional `when=upcoming|past` (`EVENT_TIMEFRAMES` in `packages/shared`), the same split as `GET /orders`: by `endsAt` at the server clock, upcoming by `startsAt` and `id` ascending, past both descending. Without `when` it is unchanged.
- **Which counts.** "Available" is the summary's `available`, which includes tickets of scheduled (not yet released) batches, as the event list's "Sold / released" does; a per-event split by release would need the batches in the summary. Whether sales have opened is left to the event page, since deciding it in the browser would use the browser clock, not the server's.

**Implementation notes (dark theme look, U8)**

- **"Split-flap"** (scheme A of three proposals; the others were warm graphite with amber, and navy): near-black neutral greys, with the signal yellow kept as it is in light mode. Until U8 the computed palette inverted the brand: the black header turned near-white, and `yellow-400` turned dark olive, so the primary button was white with olive text.
- **Still computed, with a few fixed colours.** The contrast rule is unchanged, against a neutral surface `#171717` (`white` in the dark theme, before a navy `oklch(18% 0.03 265)`). `FIXED` in `dark-palette.ts` sets three colours by hand: `yellow-300` / `yellow-400` keep Tailwind's value in both themes, and `stone-100`, which is only the page, is `oklch(16% 0 0)`. That keeps the page darker than cards, as it is in light mode.
- **Light islands instead of `dark:` twins.** `light-dark()` resolves by the `color-scheme` of the element that uses the colour. So an element with `color-scheme: light` (Tailwind's `scheme-light`) shows every palette class on it and inside it with its light value. Yellow fills with text use this: the info badge, the "starts soon" and "held" chips, the current purchase step, the focused menu item, the skip link and the home page's search panel. They look the same in both themes, with no change to their classes. `dark-palette.css` declares the colours on the islands too (`.on-dark`, `.inverse`, any `scheme-light` class), not only on `:root`: the production build's Lightning CSS rewrites `light-dark()` for older browsers as a `--lightningcss-light` / `--lightningcss-dark` switch that each `color-scheme` declaration sets, and a variable declared only on `:root` resolves there, so islands kept the page's scheme (dark text on the black bars) in the built app while `pnpm dev` looked right.
- **Two utilities in `index.css`.** `on-dark` is a dark bar (the header, table heads, "How it works"): `neutral-900` with white text, as a light island, turning `black` in the dark theme so it stands out from the page. `inverse` is the black-with-yellow fill of the primary button, the current page, the current orders tab and the selected seat. In the dark theme it becomes yellow with black text, since a black fill would vanish into the page. A seat in your own hold is the one `dark:` exception: a yellow outline, so it doesn't look like a selected seat.
- **Checked** with axe-core's `color-contrast` in Chrome in the dark theme (home, events, seat map with a hold, orders): no violations. The light theme's computed colours are unchanged.

**Implementation notes (C6.5)**

- **Security headers.** Web (`apps/web/Caddyfile`, snippet `security-headers` on the app's routes, not `/api`): `Content-Security-Policy` allowing only `'self'` (scripts, styles, images, `connect-src`, `form-action`; `object-src`/`base-uri` `'none'`, `frame-ancestors 'none'`), `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, a `Permissions-Policy` turning off camera, microphone, geolocation, payment and USB, `Cross-Origin-Opener-Policy: same-origin`, and no `Server` header. API (`securityHeadersFor()` in the `onRequest` hook, so 404s and parse errors get them too): `nosniff`, `DENY`, `no-referrer`, and `default-src 'none'; frame-ancestors 'none'` everywhere but Swagger UI (`/docs*`). The payment page already set its own (C4.1). `Strict-Transport-Security: max-age=31536000` on every host of the demo's `edge`, without `includeSubDomains` or preload, since the domain's other names aren't the demo's. No helmet: a handful of fixed headers didn't need a dependency, and helmet's CSP would have to be turned off for `/docs` anyway.
- **Staying inside the CSP** (`apps/web/src/csp.ts`, imported first by `main.tsx`): React Aria's press handling injects a `<style id="react-aria-pressable-style">` (`touch-action` for pressable elements) unless an element with that ID exists, so a `<meta>` marker takes the ID and the rule lives in `index.css` (layer `react-aria`, declared first, so lowest priority). Zod probes for `new Function` once to compile parsers; `z.config({ jitless: true })` skips that, since the probe only produces a violation. Checked in headless Chrome against the `full` profile: no violations on any page. jsdom never triggers React Aria's injection, so a component test can't prove it; a React Aria upgrade that renames the ID shows up as a console violation (and an unstyled `touch-action`), not a broken page.
- **`__Host-` cookie names: not adopted.** The prefix requires `Secure`, so the names would differ between HTTP (local, CI, `full`) and the demo, and `testtix_session` / `testtix_csrf` are a documented contract (OpenAPI security scheme, `POST /__test/sessions`' `cookie`, the tests repo). The sibling-host assumption of §3.8 stays, with the C6.3 rule that nothing but TestTix's own services and Mailpit may run under `DEMO_DOMAIN`.
- **Error page.** A route `errorElement` on a pathless route inside `RootLayout` renders `ErrorPage` ("Something went wrong", reload, home with a full page load), keeping header and footer; the error goes to `console.error`, never the page. Before, React Router's developer screen would have shown the stack.
- **Messages.** `PageQuerySchema`'s `page` and `pageSize` give one readable message for any bad value (Zod's coercion default was "expected number, received NaN"). The rest of an edge-case sweep (bad UUIDs, unknown sorts, oversized search and bodies, malformed JSON, missing session) already answered with readable problem details.
- **Audit.** `effect` (via `@prisma/config`, high: ReDoS) and `glob`/`minimatch` (via `testcontainers` → `archiver-utils`, dev only) are overridden to patched versions (`effect` 3.22.5, `glob` 14.0.6, which brings `minimatch` 11); `prisma generate` / `validate` and archiver's `glob.sync` were checked with them. `cross-spawn` (via `eslint`, `tsc-watch` and Prisma's `foreground-child`, critical: command injection on Windows, GHSA-ghv9-86vm-4v8m) is overridden to 7.1.2 since 2026-12-02.
- **Accessibility audit** (axe-core 4.14, WCAG 2.0–2.2 A/AA plus best practices, in Chrome against the `full` profile's API): home, event list with filters, event detail, seat map (empty, with a selection, with a hold), checkout, orders, a confirmed order, account, waiting room, not-found, every admin page and both admin forms showing errors, the payment page (open, with errors, unknown session): no violations. Swagger UI (`/docs`, third-party) has some (`nested-interactive`, `target-size`, `heading-order`, `region`); it's a developer tool, so it stays as shipped.

**Implementation notes (C6.4)**

- **release-please** (`googleapis/release-please-action` v5, manifest config: `release-please-config.json`, `.release-please-manifest.json`), one `node` package at the root with every workspace `package.json` and `apps/api/openapi.json` (`$.info.version`) as extra files: one version for the repo, the images and the spec. Tags `v<version>` (no component). `initial-version` 0.1.0 (release-please's default first release is 1.0.0), `bump-minor-pre-major` so a breaking change stays in 0.x, `prerelease` marks 0.x releases as GitHub pre-releases (only those). Changelog sections for `feat`, `fix`, `perf`, `revert`, `docs`. `CHANGELOG.md` is Prettier-ignored (release-please writes `*` lists).
- **Workflow** (`.github/workflows/release.yml`): `workflow_run` after a successful CI push on `main`, so the release PR follows CI and a release is only created once the release commit's CI run, images included, has passed. With `GITHUB_TOKEN`, neither the release PR nor the tag starts other workflows; that's why CI lost its `v*` tag trigger.
- **Images are promoted, not rebuilt:** `docker buildx imagetools create` gives `sha-<7>` of the release commit the tags `<version>`, plus `<major>.<minor>` and `latest` when it's the highest release. The images a release ships are the ones CI tested; a missing `sha-<7>` fails the job with instructions. A manual run with a tag repeats tagging, the `openapi.json` upload (`--clobber`) and the dispatch.
- **Dispatch:** `POST /repos/{TESTS_REPO}/dispatches` with a fine-grained PAT (`TESTS_REPO_DISPATCH_TOKEN`, the tests repo only, Contents: write), skipped while the variable `TESTS_REPO` is unset. The payload (`docs/releasing.md#tests-repo-dispatch`) names the image registry and tag in compose's `TESTTIX_IMAGE_REGISTRY` / `TESTTIX_IMAGE_TAG` terms, plus the release and spec URLs.
- Needs the repository setting _Allow GitHub Actions to create and approve pull requests_ for the release PR.

**Implementation notes (C6.3)**

- **Overlay, not a second compose file:** `docker/demo/compose.yml` is layered over `docker/compose.yml` (`docker/demo/compose.sh` runs both with `--profile full`), so the demo is the `full` profile plus its differences: `COOKIE_SECURE=true`, `WEB_BASE_URL` / the provider's `PUBLIC_BASE_URL` on HTTPS, and the secrets as `${VAR:?}` (compose refuses to start without them, so the base file's local-only defaults can't leak into the demo).
- **Four host names under `DEMO_DOMAIN`**, behind one more Caddy (`edge`, `caddy:2.11.9-alpine`, the only published ports 80/443, certificates in the `caddy-data` volume): the shop (`web:8080`), `api.` (`web:3000`, the local API's paths, so `/docs` and the tests repo work unchanged), `pay.` (only `/pay/*` and `/assets/*` of fake-payments: a separate origin like a real hosted provider, and its `/assets/pay.css` would collide with the shop's `/assets/`) and `mail.` (Mailpit with its own basic auth, `MP_UI_AUTH`, so testers' tools can read mail with the same credentials). `/metrics` answers 404 on both API addresses (`path_regexp`, after Caddy's path cleaning). Grafana stays off the demo.
- **Sibling hosts vs the CSRF cookie** (§3.8 assumes no sibling can plant cookies): `api.`, `pay.` and `mail.` could set cookies on the shop's domain, but they only serve TestTix's own code and Mailpit, which renders email HTML in an iframe sandbox without `allow-scripts`, and Mailpit's SMTP isn't public. Nothing else may be hosted under `DEMO_DOMAIN`. A `__Host-` cookie prefix when `COOKIE_SECURE` is on would remove the assumption; C6.5 decided against it (see its notes). **Exception for now:** the first deployment uses a temporary `sslip.io` name. `sslip.io` isn't on the Public Suffix List, so any other site under it can set cookies the shop receives, and its users share Let's Encrypt's per-domain limits. Move to a domain of its own before announcing the demo.
- **Client addresses:** `edge` (no `trusted_proxies`) replaces `X-Forwarded-For` with the address it saw; the web image's Caddy now reads `trusted_proxies static {$TRUSTED_PROXIES}` (empty = trust nobody, as before; the demo sets `private_ranges`), so it appends instead of replacing, and the API (`TRUST_PROXY=true`) takes the leftmost address: the client's.
- **Deploy** (`.github/workflows/demo-deploy.yml`): `workflow_run` after a successful CI push on `main` (images `sha-<7>` exist by then, since `publish` is in CI), or by hand for any ref or `image-tag`. Plain `ssh`/`tar` (no third-party action) with a pinned host key; the server's `.env` is written from the `demo` environment's secrets on every deploy (single-quoted, so compose doesn't interpolate `$`), so GitHub is the one place secrets live. `up -d --wait --no-build --remove-orphans`; `edge` is restarted when its bind-mounted Caddyfile changed. Not rolling: a deploy replaces the replicas together.
- **Nightly reset** (`.github/workflows/demo-reset.yml`, 03:17 UTC): a GitHub Actions schedule rather than cron on the server, so the run log is the reset log and it needs only HTTPS, no SSH. It runs the smoke test, then `POST /__test/reset` with the key, empties Mailpit and checks the seed is back. Both workflows share the `demo` concurrency group and are skipped until the repository variable `DEMO_DOMAIN` exists.
- **Public smoke test** (`docker/demo-smoke-test.sh`, `pnpm demo:check`): only `curl`/`jq` and the public addresses: HTTPS and HTTP→HTTPS on every name, `Secure` cookies, what must stay private (metrics, reset without the key, Mailpit without a login, the provider's API), and a purchase to the e-ticket email. `DEMO_INSECURE=true` trusts Caddy's local CA for a local run with `DEMO_DOMAIN=localhost`.

**Implementation notes (C6.2)**

- **Metrics** stay on `@prometheus-io/client` with one registry per app (`METRICS_REGISTRY`, now in `src/metrics/metrics.tokens.ts`). `HttpMetrics` is a Fastify `onResponse` hook (added in `onModuleInit`, like `TestApiAudit`), so it also sees requests a guard or the body parser rejected; it labels by `request.routeOptions.url` (the route pattern; `(unmatched)` when none matched), never the path, and times with `reply.elapsedTime`. Holds count their outcome in `HoldsService.create()` (`HoldMetrics`); held tickets and orders by status are gauges whose `collect()` queries Postgres at scrape time with the server clock, like the waiting-room gauges read Redis, so every replica reports the same values and they follow lazy expiry. A failed read leaves the gauge out instead of failing the scrape.
- **Job metrics** (`JobMetrics` in `WorkerModule`) find every `WorkerHost` and `Queue` provider with Nest's `DiscoveryService` after bootstrap and listen to the BullMQ workers' `active` / `completed` / `failed` events, so new processors are covered without code. Lag is `processedOn − (timestamp + opts.delay)` for first attempts: BullMQ zeroes `job.delay` once a delayed job (every job-schedule run) is due, and retries wait for their backoff on purpose. Queue depth (`getJobCounts`) is read at scrape time with a 1 s timeout, since BullMQ queues wait for Redis rather than fail. The worker app imports `MetricsModule` through `WorkerModule`, so `/metrics` sits next to its health routes.
- **Compose `observability` profile:** `prom/prometheus:v3.16.0` and `grafana/grafana:13.3.1`, health-checked, data in volumes `prometheus-data` / `grafana-data`. Prometheus scrapes every 5 s (minute-long k6 runs need the resolution); `prometheus.yml` includes `targets.yml`, mounted from `targets-${OBSERVABILITY_TARGETS:-full}.yml`, because Prometheus can't read environment variables: `full` uses DNS service discovery for `api` (every replica, re-read every 5 s) and `worker`; `host` scrapes `host.docker.internal:3000/3001`. Grafana is provisioned from files (data source with a fixed `uid`, the dashboard read-only in the UI, reloaded every 10 s) and allows anonymous admins with the login form off, acceptable only because the port binds to 127.0.0.1. Grafana uses only the plugins built into its pinned image (`GF_PLUGINS_PREINSTALL_DISABLED`): by default it downloads newer versions of its bundled plugins at startup and swaps them in while already serving, which made the Prometheus data source briefly answer 404 `plugin not registered` in CI. Gauges read from shared state are combined with `max`, per-process counters with `sum`.
- `observability:up` starts only `prometheus` and `grafana` (by name, so it doesn't start `full`); `observability:down` removes just those two; `full:down` / `full:reset` include the profile, so the shared network can be removed.

**Implementation notes (C6.1)**

- Three images, each a multi-stage build from the repo root (`pnpm fetch` layer, then `install --offline --frozen-lockfile` for the package's filter, build, `pnpm deploy --prod --legacy`) on `node:24.16.0-alpine`: `apps/api/Dockerfile`, `apps/web/Dockerfile`, `apps/fake-payments/Dockerfile` (C4.1). Each runs as a non-root user, has a `HEALTHCHECK` and OCI labels (`org.opencontainers.image.source` links the GHCR package to the repo). Built for linux/amd64 only (CI runners, the demo VPS); other platforms build locally with `pnpm full:up --build`.
- **api** is one image with three commands: the API (default), the worker (`node dist/worker.js`) and migrations (`prisma migrate deploy && node dist/seed/main.js --if-empty`). That needs the Prisma CLI at runtime, so `prisma` moved from devDependencies to dependencies; it adds about 200 MB (Studio, PGlite and TypeScript come with it), accepted to keep one image and one tag per release. A separate migrate image is the fix if size starts to matter. `files` in `apps/api/package.json` (`dist`, `templates`, `prisma`, `prisma.config.ts`) is what `pnpm deploy` ships. App files are root-owned and read-only for the `node` user.
- The standalone **worker** is now an HTTP app with only the health routes (`HealthModule`) on `WORKER_PORT` (default 3001), so containers can health-check it; `createWorkerApp()` (`src/worker.setup.ts`) is shared with the tests. C6.2's metrics go on the same port.
- **web** is the Vite build served by Caddy 2.11 (`apps/web/Caddyfile`, uid 10001, plain HTTP, admin API off, JSON logs). Port 8080: the SPA with `try_files` to `index.html`, hashed `/assets/*` cached immutably (a missing one is a 404), everything else `no-cache`, zstd/gzip; `/api/*` with the prefix stripped goes to the API, as in the Vite dev server. Port 3000: the API itself. Upstreams are `dynamic a api 3000` (DNS re-read every 5 s), round robin, with retries for 5 s, so every compose replica gets traffic and a restarting one is skipped. Caddy replaces a client's `X-Forwarded-For` with the address it saw (no `trusted_proxies`; C6.3 makes that configurable for the demo's edge), so the API runs with `TRUST_PROXY=true` and isn't published itself.
- **Compose `full` profile:** `migrate` (one-shot; `api` and `worker` wait for `service_completed_successfully`), `api` (`API_REPLICAS`, default 2, `WORKER_IN_PROCESS=false`), `worker`, `web` (host ports `WEB_PORT` → 8080 and `PORT` → 3000, the `pnpm dev` addresses, so `WEB_BASE_URL` and the guide examples are unchanged). The API's environment is a YAML anchor: container wiring is fixed (`NODE_ENV=production`, service URLs, `COOKIE_SECURE` false by default over plain HTTP, webhooks to `http://web:3000/webhooks/payments`), tunables pass through as `${VAR:-}` (empty = the API's default), test mode defaults on. Images are `${TESTTIX_IMAGE_REGISTRY:-testtix}/<name>:${TESTTIX_IMAGE_TAG:-dev}`, built locally or pulled. `pnpm full:check` (`docker/full-smoke-test.sh`) checks health, replicas, the web app and SPA fallback, `/api`, then resets and buys tickets through the API and the real payment page, waiting for `CONFIRMED` and the e-ticket email.
- **CI:** job `images` (after `checks`) builds the images with compose, runs `full:up` + `full:check`, and on pushes saves them as an artifact. Job `publish` (pushes to `main` and `v*` tags, after `images`, `integration`, `guide-examples` and `infra`) loads exactly those images and pushes `ghcr.io/<owner>/testtix/{api,web,fake-payments}` with `docker/metadata-action` tags: `sha-<7>`, `main`, and from release tags `<version>`, `<major>.<minor>` and `latest`. It authenticates with `GITHUB_TOKEN` (`packages: write`).

**Implementation notes (C5.3)**

- `@nestjs/throttler` 6 with one named throttler per **route group** (`src/rate-limit/rate-limit-groups.ts`): `default` (every route), `auth` (login, register, verify-email; on top of `default`), `testApi` (`/__test/*`, instead of `default`) and `verificationResend` (per user); C7.3 added `passwordReset` (per client, `RATE_LIMIT_PASSWORD_RESET=5/15m`). Limits are `<requests>/<window>` env vars (`RATE_LIMIT_DEFAULT=600/1m`, `RATE_LIMIT_AUTH=20/1m`, `RATE_LIMIT_TEST_API=300/1m`, `RATE_LIMIT_VERIFICATION_RESEND=3/15m`), off with `RATE_LIMIT_ENABLED=false`. Each group has one counter per client across all its routes (the library's default key is per route). `@RateLimit(group)` adds a route to a group, `@NoRateLimit()` takes it out of `default` (health, `/metrics`, payment webhooks: signed, and the provider retries).
- Storage is our own `RateLimitStore` on the shared ioredis client (no extra package): a Lua script `INCR`s a fixed-window counter (`testtix:ratelimit:<group>:<tracker>`) and sets its expiry on the first hit. Fixed windows are predictable for testers ("N per window from the first request"); the price is up to 2× a limit across a window boundary. Windows use Redis' real time, never the test clock. If Redis fails, requests pass (fail open, one warning per outage): the limits protect the demo and shouldn't take the API down with Redis.
- Guard order: `RateLimitModule` is imported before `AuthModule`, so the global `RateLimitGuard` runs before `AuthGuard` and `CsrfGuard` and counts per client address (IPv6 per /64), failed requests included. The per-user group needs the user, so `@RateLimit('verificationResend')` adds a route guard (`UserRateLimitGuard`, same class with a `user:<id>` tracker), which runs after the global guards.
- A blocked request gets 429 `rate-limited` (problem+json) with a plain `Retry-After` in seconds; the library's per-group `Retry-After-<name>` and `X-RateLimit-*` headers are off (`setHeaders: false`). `testtix_rate_limited_requests_total{group}` on `/metrics` counts them.
- `X-Load-Test-Key` (`LOAD_TEST_KEY_HEADER` in `packages/shared`) equal to `LOAD_TEST_KEY` (compared like the test key, in constant time) skips every group and isn't counted. Without `LOAD_TEST_KEY` the header does nothing.
- Client addresses behind proxies: `TRUST_PROXY` (`false` default, `true`, or addresses / CIDR ranges) is Fastify's `trustProxy`, passed to `createHttpAdapter(config)`. Fastify ignores hop counts (it fails closed), so they aren't accepted. The hosted demo's Caddy (C6) needs it set.
- Test API audit: a Fastify `onResponse` hook (`TestApiAudit`, added in `onModuleInit`) logs `Test API call` with method, path, status, client address, whether `X-Test-Key` was sent, request ID and duration, for every `/__test/*` response, rejected ones included (Nest interceptors don't see requests a guard rejected).
- OpenAPI: the decorators leave `x-testtix-rate-limit-*` markers; `addRateLimitDocs` turns them into a 429 response with `Retry-After` on each limited operation, naming its groups and env vars (not numbers, which are server settings), then removes the markers.
- Test harnesses (`createTestApp()`, `createIntegrationApp()`) turn rate limits off; `src/rate-limit/rate-limit.int.test.ts` turns them on with small limits against real Redis.

---

## 7. Resolved questions

| Question                                                        | Answer                                                                              |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Do performance runs use the hosted demo or only local/compose?  | Both, see §6 (sizing, rate limiting, load-run hygiene)                              |
| Bug toggles on the public demo, or versioned buggy deployments? | First version ships without intentional bugs; the bug mechanism is deferred, see §4 |
| Ticket delivery: QR in email body only, or also a PDF?          | QR in body and a PDF attachment, see §3.7                                           |
| Is the test API enabled on the public hosted demo?              | Yes, in v1; global-effect endpoints behind a key, see §4                            |
