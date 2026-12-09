# TestTix - Development plan

Status: draft v2 (2026-11-17) · Based on `Idea` and `claude/tech-stack-decisions.md` (draft v2)

**Repo:** https://github.com/azeljkovic/testtix (public, commits as `azeljkovic`) · **Local folder:** `/Users/aleksandar/code/aleksandar/testtix`
**v1 scope:** seated **and** general-admission (GA) events, USD, English UI.

## How to use this plan

- Work is split into **chunks**. Each chunk is one branch → one PR → merged to `main`. It is small enough to finish, push, test and verify in one session.
- Chunks are grouped into **milestones**. Each milestone ends with something you can demo.
- IDs (`C0.1`, `C3.2`…) are stable. Reference them in branch names (`c3-1-seat-holds-api`), PR titles and commits.
- Order inside a milestone follows the `Depends on` column. Chunks with no dependency on each other can be done in any order.

### Definition of done (every chunk)

1. CI green: lint → typecheck → unit → integration (once that stage exists).
2. New behaviour has tests at the lowest layer that proves it (unit < component < API integration).
3. If the API changed, `openapi.json` and the generated web client are regenerated. CI fails if they are stale (from C0.7).
4. New env vars are added to `.env.example` and to the Zod config schema.
5. Docs are updated where testers will look: README, `docs/testing-guide.md` (test API, seed scenarios, test cards, clock).
6. The PR description lists **verification steps** (commands, curl calls, URLs) and their results.

### Verification note for Claude's workspace

Claude's workspace has no Docker daemon, so Testcontainers can't run there. Because of that:

- The integration harness accepts `TEST_DATABASE_URL` / `TEST_REDIS_URL` / `TEST_SMTP_*` and only starts Testcontainers when they're missing. CI uses GitHub Actions service containers or Testcontainers. Claude uses natively installed Postgres/Redis where possible.
- When a chunk's integration tests can't run in the workspace, **CI is the source of truth**: Claude pushes, watches the run with `gh run watch`, and fixes until it's green.
- UI checks: Claude runs `pnpm dev` and checks pages in the browser preview, if one is available.

---

## Milestones at a glance

| Milestone                          | Chunks    | Demo at the end                                                                              |
| ---------------------------------- | --------- | -------------------------------------------------------------------------------------------- |
| **M0 Foundation**                  | C0.1–C0.7 | Empty app shell; API with `/health`, `/docs`; CI green; typed client pipeline                |
| **M1 Accounts & testability core** | C1.1–C1.6 | Register, verify email (Mailpit), log in; test API resets, seeds and controls the clock      |
| **M2 Catalogue**                   | C2.1–C2.4 | Admin creates events and releases batches; customers browse, filter, search, paginate        |
| **M3 Seats & holds**               | C3.1–C3.4 | Accessible seat map; hold with countdown; last-seat conflict returns 409                     |
| **M4 Checkout & tickets**          | C4.1–C4.5 | Pay through fake provider; order goes processing → confirmed; e-ticket (QR + PDF) in Mailpit |
| **M5 Ticket drops**                | C5.1–C5.4 | Scheduled drop with waiting room; rate limits; drop scenarios seeded                         |
| **M6 Ship v1.0**                   | C6.1–C6.5 | Images on GHCR, observability profile, hosted demo, v1.0 release triggering the tests repo   |
| **M7 Account self-service**        | C7.1–C7.4 | Change name, password and email address; reset a forgotten password by email link            |

---

## M0 - Foundation

| ID   | Chunk                                    | Depends on |
| ---- | ---------------------------------------- | ---------- |
| C0.1 | Monorepo scaffold                        | -          |
| C0.2 | CI skeleton                              | C0.1       |
| C0.3 | Local infra (Docker Compose)             | C0.1       |
| C0.4 | API skeleton                             | C0.1       |
| C0.5 | Prisma + integration test harness        | C0.3, C0.4 |
| C0.6 | Web skeleton + test setup                | C0.1       |
| C0.7 | Shared schemas + OpenAPI client pipeline | C0.4, C0.6 |

**C0.1 Monorepo scaffold**

- pnpm workspaces, Turborepo, `apps/{web,api,fake-payments}` and `packages/{shared,config}` as empty, buildable placeholders.
- `packages/config`: shared tsconfig (`strict`), ESLint flat config, Prettier.
- `.nvmrc` + `engines` (Node 24 LTS), MIT LICENSE, README with quick start, `.editorconfig`, `.gitignore`.
- Verify: `pnpm install && pnpm lint && pnpm typecheck && pnpm build` pass from a clean clone.

**C0.2 CI skeleton**

- GitHub Actions on PR and `main`: install (pnpm cache) → lint → typecheck → unit (Vitest with a placeholder test). Turbo cache.
- Verify: a PR shows a green check, and a deliberately broken lint rule fails it.

**C0.3 Local infra**

- `docker/compose.yml`: postgres, redis, mailpit, with health checks and named volumes. Placeholder profiles `full` and `observability`.
- `pnpm infra:up` / `infra:down` scripts. `.env.example`.
- Verify: `docker compose up -d` makes all services healthy, and the Mailpit UI is reachable.

**C0.4 API skeleton**

- NestJS app, `nestjs-pino` with request IDs, Zod-validated config module (fails fast on bad env).
- `nestjs-zod` wired. OpenAPI at `/docs` and `/openapi.json`.
- `GET /health` (liveness) and `GET /health/ready` (checks db and redis), `/metrics` (`@prometheus-io/client` defaults; `prom-client` is deprecated in its favour).
- Global error format (problem+json style: `type`, `title`, `status`, `detail`, `errors[]`).
- Vitest + `unplugin-swc` set up, unit test for the config schema.
- Verify: `curl /health` returns 200, `/docs` renders, logs are JSON with a request ID.

**C0.5 Prisma + integration harness**

- Prisma set up with an initial migration (minimal `User` table, enough to prove the pipeline).
- Integration test project: global setup starts Postgres and Redis (Testcontainers, or the `TEST_*` URLs), runs `prisma migrate deploy`, boots the Nest app for Supertest, truncates between test files.
- CI: an integration stage is added.
- Verify: an integration test hits `/health/ready` against real Postgres and Redis, and passes in CI.

**C0.6 Web skeleton**

- Vite + React + React Router + TanStack Query + Tailwind + React Aria Components.
- App shell: header, nav, footer, 404 page, a skip-to-content link, document titles per route.
- Vitest + React Testing Library + MSW + `vitest-axe`, with one component test and one axe test.
- Vite dev proxy `/api` → API.
- Verify: `pnpm dev` renders the shell, and the tests and axe check pass.

**C0.7 Shared schemas + client pipeline**

- `packages/shared`: Zod schemas, enums and constants (order statuses, roles, error codes).
- Script: build the API → export `openapi.json` → `openapi-typescript` → typed `openapi-fetch` client in `apps/web`.
- CI: regenerate, then `git diff --exit-code` (fails on a stale spec). Upload `openapi.json` as a CI artifact.
- Verify: changing a response schema without regenerating fails CI.

---

## M1 - Accounts & testability core

| ID   | Chunk                                  | Depends on       |
| ---- | -------------------------------------- | ---------------- |
| C1.1 | Test mode + ClockService               | C0.5             |
| C1.2 | Domain data model + deterministic seed | C0.5             |
| C1.3 | Test API: reset, seed scenarios        | C1.1, C1.2       |
| C1.4 | Auth API (sessions, roles, CSRF)       | C1.2             |
| C1.5 | Mailer + account verification email    | C1.4             |
| C1.6 | Web auth pages                         | C1.4, C1.5, C0.7 |

**C1.1 Test mode + ClockService**

- `TESTTIX_TEST_MODE` gates a `TestModule`. When it's off, `/__test/*` returns 404 and the module isn't loaded.
- `ClockService` is the only source of server "now". Its state (frozen at / offset) lives in **Redis**, so all API replicas and workers see the same time.
- `POST /__test/clock` with `{ freezeAt | advanceBy | reset }` and `GET /__test/clock`.
- `X-Test-Key` guard for global-effect endpoints, enabled when `TEST_API_KEY` is set (hosted demo). Endpoints stay open when it's unset (local).
- Lint rule (or a unit check) that bans `new Date()` / `Date.now()` in `apps/api/src` outside `ClockService`.
- Verify: integration tests for freeze, advance, reset, a 404 with test mode off, and a 401 without the key when the key is configured.

**C1.2 Domain data model + seed**

- Prisma models: `User`, `Session`, `Venue`, `Section` (type `SEATED` or `GA`; GA has a capacity), `Seat` (venue layout, seated sections only), `Event` (category: concert / talk / meetup; status: draft / published / cancelled; `salesOpenAt`, `holdDurationSec`, `maxTicketsPerOrder`, drop settings), `InventoryUnit` (one sellable ticket for an event: `sectionId`, nullable `seatId` (null for GA), `status`, `priceCents`, `holdId`, `heldUntil`, `batchId`), `Hold` (one per user and event; added in C1.2, see tech-stack §3.1), `TicketBatch`, `Order`, `OrderItem`, `Ticket`, `PaymentEvent` (webhook idempotency).
- Seated and GA inventory share one model, so holds, expiry, orders and tickets use one code path. An event can mix both, e.g. a festival stage with seated stands and a GA standing area.
- Money is stored as integer cents, currency USD (constant in `shared`).
- Indexes for list queries and inventory lookups. Every list sort has a unique tiebreaker (`id`).
- Seed: Faker with a fixed seed, plus named fixture venues and events (stable slugs and IDs).
- Verify: running the seed twice produces an identical data hash (tested), and `prisma migrate reset` works (Prisma 7 no longer seeds on reset: `pnpm db:reset && pnpm db:seed`).

**C1.3 Test API: reset and scenarios**

- `POST /__test/reset`: truncates everything, reseeds deterministically, resets the clock. Key-guarded when a key is configured.
- `POST /__test/seed/{scenario}` is additive and returns the created IDs. Starting scenarios: `basic-catalogue`, `sold-out-event`, `one-seat-left`. Later chunks add more.
- Separate rate limit and logging for `/__test/*` were deferred to C5.3 (done there).
- Verify: integration tests show reset restores the baseline and each scenario returns usable IDs.

**C1.4 Auth API**

- `POST /auth/register`, `/auth/login`, `/auth/logout`, `GET /auth/me`. argon2 hashing.
- Sessions in Postgres, HttpOnly SameSite=Lax cookie, sliding expiry through `ClockService`.
- CSRF double-submit (`GET /auth/csrf` or a cookie, plus a header on state-changing requests).
- `@Roles()` decorator + guards for `CUSTOMER` and `ADMIN`.
- `POST /__test/sessions` `{ role, email? }` → creates the user and returns a session cookie and CSRF token.
- Users whose `passwordHash` isn't an argon2 hash (seed scenario buyers, `!locked`) can't log in: login answers like a wrong password, never 500.
- Verify: integration tests for wrong password, duplicate email, an expired session (advance the clock), a missing CSRF token returning 403, and customer vs admin guard checks.

**C1.5 Mailer + verification email**

- Nodemailer SMTP → Mailpit. Handlebars templates with HTML and text parts, plus a shared layout.
- Verification token on register; `POST /auth/verify-email`; resend endpoint. Unverified users can log in but can't check out (enforced in C4.2).
- Mailpit added to the integration harness. A test helper queries the Mailpit API (`waitForEmail(to, subject)` with polling).
- Verify: an integration test registers, reads the email from Mailpit, follows the token, and sees the user verified.

**C1.6 Web auth pages**

- Register, log in, log out, verify-email landing, resend verification, and an account menu.
- Forms use React Hook Form + Zod resolver with schemas from `shared`. Server field errors map to fields.
- Route guards for logged-in and admin routes. A session query is used across the app.
- Verify: component tests (MSW) for validation and error states, an axe check on each form, and a manual run against the real API.

**M1 demo:** register in the UI → email arrives in Mailpit → verify → log in. `POST /__test/reset` and the clock endpoints work.

---

## M2 - Catalogue

| ID   | Chunk                             | Depends on |
| ---- | --------------------------------- | ---------- |
| C2.1 | Admin events + ticket batches API | C1.4       |
| C2.2 | Public catalogue API              | C1.2       |
| C2.3 | Web: event list + detail          | C2.2, C0.7 |
| C2.4 | Web: admin area                   | C2.1, C1.6 |

**C2.1 Admin events API**

- CRUD for venues (with a section/row/seat layout generator for seated sections and a capacity for GA sections) and events. Actions: publish, unpublish, cancel.
- `POST /admin/events/:id/batches`: releases inventory at a price, optionally scheduled. Seated: by section or a seat ID list. GA: a quantity per GA section. Unreleased inventory isn't sellable.
- Validation: a published event needs at least one released batch; you can't edit layout after sales.
- Verify: integration tests for role checks (customer gets 403, anonymous gets 401), full lifecycle and validation errors. This is also the **API-based data setup** path the external test repo will use, so it gets documented in the testing guide.

**C2.2 Public catalogue API**

- `GET /events` with filters (category, date range, venue, availability), `q` search (title and performer, case-insensitive), sort (date / price / name) with an `id` tiebreaker, page-based pagination (`page`, `pageSize`, `total`, `totalPages`).
- `GET /events/:slug` with an availability summary (available / held / sold per section, seated or GA, price range).
- Filter `seating=seated|ga|mixed`.
- Published events only.
- Verify: integration tests for every filter, pagination boundaries (first, last, beyond last, page size of 1), stable order on equal dates, and an empty result.
- Also added: `GET /venues` (venues with published events), the choices for the venue filter.

**C2.3 Web: event list + detail**

- List page: filters, a debounced search (fixed **300 ms**, defined as a constant in `shared` and documented), pagination. All state lives in the URL query (shareable, back button works).
- Loading skeletons, empty and error states. Detail page with an availability summary and a "Choose seats" call to action.
- Verify: component tests for the debounce (fake timers), URL sync and pagination controls, plus axe checks.

**C2.4 Web: admin area**

- Admin-only routes: event list (including drafts), create/edit event (seated, GA or mixed sections), release a batch, publish or cancel.
- Verify: component tests and a manual flow where admin creates and publishes an event that then appears in the public list.
- Also added: venue list and venue create/edit/delete pages with a layout editor (seated and GA sections), since an event's sections come from its venue. Individual seats are released through the API only.

**M2 demo:** admin creates and publishes an event; a customer finds it through filters and search.

---

## M3 - Seats & holds

| ID   | Chunk                         | Depends on |
| ---- | ----------------------------- | ---------- |
| C3.1 | Seat map + holds API (atomic) | C2.1, C1.1 |
| C3.2 | BullMQ setup + hold sweeper   | C3.1       |
| C3.3 | Web: accessible seat map      | C3.1, C2.3 |
| C3.4 | Web: hold flow + countdown    | C3.3       |

**C3.1 Seat map + holds API**

- `GET /events/:id/seats`: layout plus per-seat status for seated sections, and an available count per GA section. Expiry is evaluated lazily (`heldUntil < clock.now()` counts as available).
- `POST /events/:id/holds` `{ seats: [seatId], ga: [{ sectionId, quantity }] }`: all-or-nothing inside one interactive transaction.
  - Seated: atomic conditional update per seat (`WHERE status = 'AVAILABLE'` or expired). Any seat lost → 409 with the conflicting seat IDs.
  - GA: claim N units with `SELECT … FOR UPDATE SKIP LOCKED LIMIT n`, then a conditional update. Fewer than N available → 409 with the remaining count.
  - Max tickets per hold (default 6, configurable per event). One active hold per user per event; a new hold replaces the old one.
- `GET /holds/current`, `DELETE /holds/:id`.
- Scenarios: `one-seat-left` is extended; `hold-about-to-expire`, `ga-meetup` and `ga-last-ticket` are added.
- Verify: integration tests, including **concurrency tests**: 20 parallel requests for the last seat produce exactly one 201 and nineteen 409s, and 20 parallel requests for the last 3 GA tickets (1 each) produce exactly three 201s; both run 10 times. Also: hold expiry through `advanceBy`, the max-tickets limit, holding a sold seat, and a mixed seated + GA hold rolling back fully when one part fails.

**C3.2 BullMQ + hold sweeper**

- `@nestjs/bullmq` setup. A worker runs in the same process by default, or as a separate `worker` entrypoint via env, so it can scale on its own.
- Repeatable sweeper job clears expired holds (cleanup only).
- Verify: an integration test with the sweeper disabled shows expired seats are still available (correctness doesn't depend on the sweeper); with it enabled, rows are cleaned after `advanceBy`.

**C3.3 Web: accessible seat map**

- Hand-built seat map. Rows and sections are labelled. Grid semantics with roving tabindex and arrow-key navigation; Enter or Space toggles a seat.
- Each seat has an accessible name, e.g. "Section A, row B, seat 12, $45.00, available".
- Seat states are shown by shape or icon **and** colour, never colour alone. There's a legend and a live region that announces selection changes.
- GA sections get an accessible quantity stepper (labelled, min/max announced, shows remaining count) instead of a seat grid. Mixed events show both.
- A selection summary shows seats, GA quantities and a running total in USD.
- Verify: component tests for keyboard navigation, selection and the GA stepper limits, axe checks with zero violations, and a manual screen-reader pass noted in the PR.

**C3.4 Web: hold flow + countdown**

- "Hold seats" button. A 409 shows which seats were taken and refreshes the map.
- Countdown is derived from the hold's server `expiresAt` and the browser clock (`Date.now()` only, no extra timers), so Playwright's clock control works.
- On expiry: a banner, the selection clears, and the map refreshes. Release-hold button.
- Verify: component tests with fake timers cover the countdown and expiry, and the conflict path is tested with MSW.

**M3 demo:** select seats with the keyboard (or a GA quantity), hold them, watch the countdown; a second browser trying the same seat or the last GA ticket gets a clear conflict.

---

## M4 - Checkout & tickets

| ID   | Chunk                                    | Depends on      |
| ---- | ---------------------------------------- | --------------- |
| C4.1 | Fake payments service                    | C0.4            |
| C4.2 | Orders API                               | C3.1, C4.1      |
| C4.3 | Webhook handling + order processing jobs | C4.2, C3.2      |
| C4.4 | Ticket generation + e-ticket email       | C4.3, C1.5      |
| C4.5 | Web: checkout, order status, my tickets  | C4.2–C4.4, C3.4 |

**C4.1 Fake payments service**

- `apps/fake-payments`: a small NestJS app, for consistent tooling.
- `POST /sessions` (amount, currency, `returnUrl`, `webhookUrl`, metadata) → payment page URL. The server-rendered payment page has a card form and an accessible layout.
- Test cards (documented): success, decline, insufficient funds, no webhook, delayed webhook (configurable), duplicate webhook.
- Webhooks are signed with HMAC-SHA256 plus a timestamp header (replay window) and retried on non-2xx with backoff.
- Added to compose (its Dockerfile comes forward from C6.1). Its own unit and integration tests use a webhook receiver stub.
- Verify: tests cover each card's behaviour and that signatures verify with the shared secret.

**C4.2 Orders API**

- `POST /orders` `{ holdId }`: re-validates the hold in the same transaction, requires a verified email, creates `PENDING_PAYMENT`, creates a payment session, and returns `paymentUrl`.
- `GET /orders/:id` returns status, items and `retryAfterMs`. `GET /orders` lists my orders, paginated.
- An unpaid order becomes `EXPIRED` when its hold expires (evaluated lazily, plus a sweep).
- Verify: integration tests for an expired hold, someone else's hold, an unverified user, and expiry via the clock.

**C4.3 Webhook handling + processing**

- `POST /webhooks/payments`: signature and timestamp check (400 on failure), idempotent on the provider event ID (`PaymentEvent` unique), enqueues a job.
- Job: `PROCESSING` → `CONFIRMED` (seats become SOLD) or `FAILED` (seats released). `JOB_PROCESSING_DELAY_MS` is configurable.
- A late success webhook for an `EXPIRED` order is recorded and flagged for refund, never sold. This rule is documented.
- From C4.2: an order owns its hold until it is paid, and `deleteHold()` expires only `PENDING_PAYMENT` orders. Moving an order to `PROCESSING` must keep its tickets safe from hold release, replacement and the sweeper (e.g. move the units off the hold, or make those paths skip it). Free orders (total 0, no payment session) are confirmed without a webhook.
- Verify: integration tests where a duplicate webhook causes one transition, a bad signature returns 400, out-of-order webhooks are handled, and an end-to-end run with the real fake-payments container works.

**C4.4 Tickets + e-ticket email**

- On confirm: one ticket per inventory unit with a unique, unguessable code.
- QR via `qrcode` and PDF via `pdfkit` (one page per ticket with QR, event, seat or "General admission – {section}", and order ID).
- Order confirmation and e-ticket emails use HTML and text parts, a QR in the body (inline CID image) and the PDF attached.
- `GET /tickets/:id/pdf` for download (owner only).
- Scenario: `confirmed-order`.
- From C4.3: orders are confirmed only in `OrderProcessingService.finalize()` (the processing job), for paid and free orders alike; issue tickets and send the emails from there (e.g. a follow-up job), keeping the job idempotent.
- Verify: an integration test reads Mailpit, checks the PDF page count equals the ticket count (seated and GA), and decodes the QR to the ticket code.

**C4.5 Web checkout + orders**

- Checkout review page (seats, total, hold countdown) → redirect to the payment page.
- The return page polls the order using `retryAfterMs`, with clear processing, confirmed, failed and expired states and retry or "back to event" actions.
- My orders and tickets pages with PDF download.
- From C4.4: the e-ticket email links to `<WEB_BASE_URL>/orders/<order id>` (the same page the provider returns to), so that route shows the order. Each order item has `ticket: { id, code } | null`; download with `GET /tickets/{ticketId}/pdf` (needs the session cookie, so link to it through the API base URL). The `confirmed-order` scenario gives a logged-in customer with three tickets.
- Verify: component tests for every status (MSW), and a manual full purchase showing the ticket email in Mailpit.

**M4 demo:** a full purchase end to end; a decline card gives a failed order with the seats released; a delayed card shows "processing" for a while.

---

## M5 - Ticket drops

| ID   | Chunk                               | Depends on |
| ---- | ----------------------------------- | ---------- |
| C5.1 | Waiting room API + admission job    | C3.2, C2.1 |
| C5.2 | Web: waiting room                   | C5.1, C3.3 |
| C5.3 | Rate limiting + test API limits     | C1.3       |
| C5.4 | Drop scenarios + testing guide pass | C5.1–C5.3  |

**C5.1 Waiting room API**

- Admin drop settings: `salesOpenAt`, `waitingRoomEnabled`, `admissionRatePerSec`, admission token TTL.
- `POST /events/:id/queue` → queue token (idempotent per user, using a Redis sorted set scored by join time). Before `salesOpenAt` everyone joins in a random order at open; after open, by join order. This rule is documented.
- `GET /queue/:token` returns position, estimated wait, `retryAfterMs`, and `admitted` with an admission token.
- An admission job uses the clock and admits N per second.
- The seat map and holds of drop events require a valid admission token. Without one you get 403 with the code `QUEUE_REQUIRED`.
- Queue length and admission rate are exported to `/metrics`.
- Verify: integration tests with a frozen clock (before open → advance → admitted in batches of N), an expired admission token, and joining twice returning the same token.
- Also added: `GET /events/{slug}` has `waitingRoomEnabled`; turning the waiting room off lets everyone waiting in; joining again after an admission expired queues at the back with new tokens.

**C5.2 Web: waiting room**

- Pre-sale countdown, queue page with position and estimated wait (polling), a live region for position changes, and an automatic move to the seat map when admitted.
- From C5.1: the event page knows a drop by `waitingRoomEnabled` (`GET /events/{slug}`). Join with `POST /events/{eventId}/queue` (201 new, 200 existing), poll `GET /queue/{token}` with `retryAfterMs` (null stops), statuses `PRE_SALE` / `WAITING` / `ADMITTED` / `EXPIRED` (`QUEUE_STATUSES`). Send `admission.token` in `X-Admission-Token` (`ADMISSION_TOKEN_HEADER`) on the seat map and hold requests; a 403 `queue-required` (expired admission included) means back to the queue. The admin event form doesn't have the drop settings yet (`waitingRoomEnabled`, `admissionRatePerSec`, `admissionTokenTtlSec`); add them here.
- Verify: component tests for every queue state, plus axe checks.
- Also added: the admin event page shows the drop settings; the seat map page of a drop shows the admission's countdown ("Your turn ends in") and goes back to the waiting room when it ends; an ended turn offers "Join the queue again" and links to checkout if tickets are still held.
- For C5.4: the UI needs nothing from a scenario beyond a drop event (`waitingRoomEnabled`) and logged-in customers; an e2e test can queue many customers through the API and watch one in the browser.

**C5.3 Rate limiting**

- `@nestjs/throttler` with Redis storage. Limits per route group are set through env.
- `X-Load-Test-Key` lifts limits; `/__test/*` gets its own limit and an audit log line.
- 429 responses include `Retry-After`.
- A per-user limit on `POST /auth/verify-email/resend` (C1.5 left a TODO).
- Verify: integration tests that exceed a limit, bypass it with the key, and check the test API limit.
- Also added: groups `default` / `auth` (login, register, verify-email) / `testApi` / `verificationResend` with `<requests>/<window>` env vars (`RATE_LIMIT_*`, `RATE_LIMIT_ENABLED`); counting before authentication; 429 `rate-limited` problem type; health, `/metrics` and webhooks unlimited; `TRUST_PROXY` for client addresses behind proxies; fail open without Redis; reset clears the counters; `testtix_rate_limited_requests_total{group}` on `/metrics`; the 429 documented per operation in OpenAPI.
- For C5.4 and C6: k6 runs and scenario setup that make many calls send `X-Load-Test-Key` (the server's `LOAD_TEST_KEY`); the hosted demo sets `LOAD_TEST_KEY` and `TRUST_PROXY` (Caddy in front of the API).

**C5.4 Drop scenarios + testing guide**

- Scenarios: `drop-in-5-min`, `drop-open-now`, `large-venue-drop` (sized for k6).
- From C5.1: scenario events set `waitingRoomEnabled`, `admissionRatePerSec` and `admissionTokenTtlSec` on the event row; queues live in Redis, so a scenario can't pre-fill one (customers join through the API).
- `docs/testing-guide.md` is completed: test mode, test API reference, all scenarios, test cards, the clock, data-isolation patterns and the polling contract (`retryAfterMs`).
- Verify: each scenario runs from a clean reset, and the guide examples run as written (a script runs the curl examples in CI).
- Also added: drop bodies (`admissionRatePerSec`, `admissionTokenTtlSec`; `salesOpenInSec` for `large-venue-drop`, default 300) and defaults (100 tickets at 5 per second for the small drops; 10 000 at 100 per second for the large one); drop openings in whole seconds, with every batch released at the opening; every scenario event reports its waiting-room settings. `pnpm docs:examples` (`scripts/check-guide-examples.mjs`) runs each `sh` block after a reset, failing on curl 4xx/5xx; HTML comments group blocks (`group=…`), allow errors (`http-errors`) or skip them. Guide sections for the test API reference, drop scenarios, polling and test isolation. Fixed: joins in the same millisecond after a drop's opening (every join, with a frozen clock) lost their join order.
- For C6: the examples spell out `http://localhost:3000` and reset the data, so they run against local or CI servers, not the hosted demo. The tests repo's k6 drop test starts from `large-venue-drop` and sends `X-Load-Test-Key`.

**M5 demo:** schedule a drop 5 minutes ahead, fast-forward the clock, many clients queue and get admitted at the configured rate.

---

## M6 - Ship v1.0

| ID   | Chunk                                   | Depends on |
| ---- | --------------------------------------- | ---------- |
| C6.1 | Dockerfiles + `full` profile + GHCR     | M4         |
| C6.2 | Observability profile                   | C6.1, C5.1 |
| C6.3 | Hosted demo deployment                  | C6.1       |
| C6.4 | Release automation + tests repo trigger | C6.1       |
| C6.5 | v1.0 hardening pass                     | all        |

**C6.1 Images**

- Multi-stage Dockerfiles for api (with a separate worker command) and web (static build served by Caddy); fake-payments already has one (C4.1, run by the default compose services). Non-root users and health checks.
- Compose `full` profile runs everything. API replicas sit behind Caddy.
- CI builds the images and pushes to GHCR on `main` (SHA tag) and on tags (semver tag).
- Verify: from a clean machine, `docker compose --profile full up` passes a smoke script (health checks, a test purchase through the API).
- Also added: one api image for the API, the worker and the migrations (`prisma` is now a runtime dependency); a `migrate` service that also seeds an empty database (`seed --if-empty`); the standalone worker serves `/health` and `/health/ready` on `WORKER_PORT` (3001); Caddy serves the web app on `WEB_PORT` (5173) and the API on `PORT` (3000), the `pnpm dev` addresses; `pnpm full:up|check|down|reset`; CI pushes only images that passed the smoke test, after every other job (`ghcr.io/azeljkovic/testtix/{api,web,fake-payments}`, tags `sha-<7>`, `main`, semver, `latest`), linux/amd64 only.
- For C6.2: scrape the API replicas (Prometheus' Docker or DNS discovery of `api`, port 3000, `/metrics`) and the worker on port 3001, where its metrics endpoint goes. The API logs every request, health checks included.
- For C6.3: the demo can run the `full` profile with registry images (`TESTTIX_IMAGE_REGISTRY`, `TESTTIX_IMAGE_TAG`) behind a TLS-terminating Caddy in front of `web`; set `COOKIE_SECURE=true` there (the profile defaults it to false), `TEST_API_KEY`, `LOAD_TEST_KEY`, and real secrets for `PAYMENTS_*` and `POSTGRES_PASSWORD`. GHCR packages start private: make them public (package settings) so the tests repo and the VPS can pull without a token.
- For C6.4: release tags `v*` already publish semver image tags; the dispatch to the tests repo can send `sha-<7>` or the version.

**C6.2 Observability**

- `observability` profile: Prometheus scraping api and worker, plus Grafana with a provisioned "Ticket drop" dashboard (request rate and latency, holds, 409s, queue length, admissions, orders by status, job lag).
- Verify: a short local load script makes the dashboard panels move.
- Also added: API metrics `testtix_http_requests_total{method,route,status}` and `testtix_http_request_duration_seconds` (route patterns, every response), `testtix_hold_requests_total{outcome}`, `testtix_held_tickets{event_id}` and `testtix_orders{status}` (read from Postgres at scrape time, by the status customers see); worker metrics `testtix_job_wait_seconds` (lag of first attempts), `testtix_job_duration_seconds{outcome}` and `testtix_job_queue_jobs{state}`, on the worker's own `/metrics` (port 3001) or the API's with the worker inside. Prometheus 3.16 (5 s scrapes, the `api` replicas by Docker DNS, or `OBSERVABILITY_TARGETS=host` for `pnpm dev`) and Grafana 13.3 (anonymous admin on 127.0.0.1, the dashboard as its home page) on ports 9090 and 3030; `pnpm observability:up|check|load|down`; `scripts/drop-load.mjs` (a `drop-open-now` drop with contention for the same seats, declined and unpaid orders); the smoke check runs every dashboard query against Prometheus and a short drop, in CI's `images` job too; metrics reference in the testing guide.
- For C6.3: Caddy serves every API path on port 3000, `/metrics` included; the hosted demo should not expose it (or Grafana, which has no login) publicly. Run the profile there behind basic auth, or keep it local and point `targets-*.yml` at the demo.
- For C6.4: nothing; the dashboard JSON and Prometheus config are plain files in the repo, not images.

**C6.3 Hosted demo**

- Production compose on the VPS: Caddy with automatic TLS, `TEST_API_KEY`, `LOAD_TEST_KEY`, webhook secret; Mailpit UI exposed with basic auth or read-only.
- Deploy workflow (SSH + `docker compose pull && up -d`) and a nightly reset cron.
- Verify: a public smoke check against the demo URL and a nightly reset log entry.
- Also added: `docker/demo/compose.yml`, an overlay on the `full` profile (secrets required, `COOKIE_SECURE=true`) with `edge`, a Caddy with automatic TLS for `DEMO_DOMAIN` (shop), `api.` (the API at local paths), `pay.` (only the payment page) and `mail.` (Mailpit with `MP_UI_AUTH` basic auth); `/metrics` 404 publicly; the web image's Caddy keeps the edge's `X-Forwarded-For` (`TRUSTED_PROXIES`); `docker/demo/compose.sh` on the server; workflows **Demo deploy** (after CI on `main`, or by hand with a ref or image tag; writes the server's `.env` from the `demo` environment, SSH with a pinned host key) and **Demo nightly reset** (03:17 UTC, smoke test then reset and empty Mailpit), both skipped until the `DEMO_DOMAIN` repository variable is set; `docker/demo-smoke-test.sh` (`pnpm demo:check`, `--reset`); runbook `docs/hosted-demo.md`; a "Hosted demo" section in the testing guide.
- Verified locally (`DEMO_DOMAIN=localhost`, Caddy's local CA): the smoke test with `--reset` passes, and the API sees the real client address through both Caddys.
- Live check (2026-12-02, commit `f9148d5`) on a Contabo Cloud VPS 4 (4 vCPU / 8 GB, Ubuntu 24.04): **Demo deploy** by hand passed with its public smoke test ([run](https://github.com/azeljkovic/testtix/actions/runs/46977014167), second attempt; the first timed out pulling from Docker Hub), and **Demo nightly reset** by hand passed its smoke test and reseeded the data ([run](https://github.com/azeljkovic/testtix/actions/runs/46978918229)).
- Domain of its own (2026-12-09): `DEMO_DOMAIN` moved from a temporary `sslip.io` name (a parent domain shared with strangers, see tech-stack C6.3 notes) to `testtix.dev`, with DNS at Cloudflare (DNS only, not proxied). **Demo deploy** by hand passed with its public smoke test ([run](https://github.com/azeljkovic/testtix/actions/runs/48412400110)); the README now announces the demo.
- For C6.4: the deploy runs for every `main` commit already; release tags can deploy by hand (`image-tag` = the version) or get a `push: tags` trigger. Add the release tags to the `demo` environment's deployment branches.
- For C6.5: the demo's sibling hosts can set cookies on the shop's domain (see tech-stack C6.3 notes); consider `__Host-` cookie names when `COOKIE_SECURE` is on. Security headers (HSTS, CSP) belong in the web image's Caddyfile, so the demo gets them through `edge`.

**C6.4 Release automation**

- Semver tags, a changelog generated from Conventional Commits, and a GitHub Release with `openapi.json` attached.
- On release, a `repository_dispatch` with the image tag is sent to the tests repo.
- Verify: a `v0.x` pre-release runs the whole flow.
- Also added: release-please (`release-please-config.json`, `.release-please-manifest.json`) with one version for the whole repo (every `package.json` and `openapi.json`'s `info.version`), first release 0.1.0, 0.x releases as GitHub pre-releases; workflow **Release** (`.github/workflows/release.yml`) after each passing CI run on `main`: it keeps the release PR up to date, and once a merged release PR's commit passes CI it tags it, creates the release, gives that commit's tested `sha-<7>` images the tags `<version>`, `<major>.<minor>` and `latest` (no rebuild; CI no longer runs on `v*` tags), attaches `openapi.json` and sends `testtix-release` to the tests repo (variable `TESTS_REPO`, secret `TESTS_REPO_DISPATCH_TOKEN`; skipped until set); a manual run with a tag repeats the publishing; runbook and the dispatch payload in `docs/releasing.md`.
- Live check after merging: the repository setting _Allow GitHub Actions to create and approve pull requests_ must be on; then merge the first release PR (`0.1.0`) and check the release, its asset and the image tags. The dispatch waits for the tests repo.
- For C6.5: release 1.0 with a `Release-As: 1.0.0` commit footer (release-please would otherwise stay in 0.x); 1.0 releases aren't pre-releases. The README's status note still says "early development".

**C6.5 v1.0 hardening**

- Pass through security headers, error messages, edge-case review, dependency audit, a README polish and a full accessibility audit of the main flows. Then tag `v1.0.0`.
- Also added: security headers on the web image (strict `'self'`-only CSP, `nosniff`, `DENY`, referrer and permissions policies, COOP, no `Server`), on every API response (`default-src 'none'` except Swagger UI) and HSTS on every demo host, checked by `pnpm full:check` and `pnpm demo:check`; `src/csp.ts` in the web app so React Aria's injected `<style>` and Zod's `new Function` probe stay inside the policy; a route error page ("Something went wrong") inside the layout; readable `page` / `pageSize` messages; `pnpm.overrides` for `effect` (high, via Prisma) and `glob` (moderate, via Testcontainers) and a CI `audit` job (`pnpm audit --audit-level high`); no `__Host-` cookie prefix (names stay a contract, see tech-stack C6.5 notes); a "Security headers" section in the testing guide; README status and a v1 summary.
- Verified: unit and component tests, `pnpm full:check`, headless Chrome on the `full` profile with no CSP violations, and an axe-core audit (WCAG 2.2 AA + best practices) of every main page and state with no violations (Swagger UI aside; see tech-stack C6.5 notes). A `Release-As: 1.0.0` footer makes release-please's next release PR propose 1.0.0; merging it tags `v1.0.0`.

---

## M7 - Account self-service (post v1)

| ID   | Chunk                 | Depends on |
| ---- | --------------------- | ---------- |
| C7.1 | Account API           | -          |
| C7.2 | Web: account settings | C7.1       |
| C7.3 | Password reset API    | C7.1       |
| C7.4 | Web: password reset   | C7.3       |

**C7.1 Account API**

- `GET /account` (user, `pendingEmailChange`, `credentialsLocked`), `PATCH /account` (name), `PUT /account/password` (current password required; ends the user's other sessions; notice email), `POST` / `DELETE /account/email-change` and public `POST /account/email-change/confirm`.
- Email changes stay pending until the link sent to the new address is opened (table `email_change_requests`, one per user, replaced by a new request); the old address stays the login until then. Confirming makes the new address the verified email and tells the old address.
- Seeded accounts can change their name but not their password or email (403 `account-locked`), so the shared demo can't be locked out.
- New problem codes `current-password-wrong` and `account-locked`; link errors reuse the verification codes; rate limits reuse the `auth` and `verificationResend` groups.
- Verify: integration tests for each rule (wrong password, session revocation, pending state, link replaced, cancelled, expired with the test clock, address taken before and during confirmation, unverified users, seeded accounts, SMTP down), and a testing-guide example that runs the email change end to end through Mailpit.

**C7.2 Web: account settings**

- `/account` gets forms for the name, the email address (with the pending change and "Cancel change") and the password (with a confirmation field); seeded accounts see why they can't change their email or password. A landing page `/confirm-email-change?token=…` confirms the change.
- The header's account menu shows a new name at once.
- Verify: component tests (MSW) for each form's validation, server errors on their fields, success and the locked state; the landing page's outcomes; axe checks; a manual run against the real API and Mailpit.
- Also added: the account page loads `GET /account` (skeleton, error with "Try again"); a confirmation field for the new password, checked in the browser only; "Email address already in use" on the landing page when someone registered the address before the link was opened; `LinkResult` shared by both email landing pages; an "Account settings" section in the testing guide.

**C7.3 Password reset API**

- Public `POST /auth/password-reset` (`{ email }`, always 202, email sent after the response so it doesn't reveal which addresses have accounts) and `POST /auth/password-reset/confirm` (`{ token, newPassword }`, 204).
- Links in a new table `password_reset_tokens` (one per user, replaced by a new request), single use, expiring after `PASSWORD_RESET_TTL_MINUTES` (default 60) on the server clock; errors reuse `verification-token-invalid` / `-expired`.
- Confirming ends every session of the account, verifies an unverified email, cancels a pending email change and sends the `password-changed` notice. Seeded accounts get an email explaining why there is no link; accounts nobody can log in as (scenario buyers) get nothing.
- Rate limits: both routes in `auth`, the request also in a new client-scoped group `passwordReset` (`RATE_LIMIT_PASSWORD_RESET`, default `5/15m`).
- Verify: integration tests for each rule (unknown, seeded and scenario-buyer addresses, replaced, used, concurrently used and expired links, sessions ended, verification and pending email change, validation, rate limit, SMTP down), and a testing-guide example that runs the reset end to end through Mailpit.

**C7.4 Web: password reset**

- `/forgot-password` (email, then "If an account uses …, we've sent a link") and `/reset-password?token=…` (new password with a confirmation field; outcomes for missing, expired and invalid links, each linking back to `/forgot-password`). On success, the login page with a "Your password is reset" notice.
- The login page links "Forgot your password?".
- Verify: component tests (MSW) for both pages' validation, server errors, success and link outcomes, the login link and notice; axe checks; a manual run against the real API and Mailpit, including an expired link with the test clock.
- Also added: "Check your email" offers "send another link" (the form again, address kept); a token too long to be real shows "Reset link not valid" without calling the API; the forgot and reset pages count as auth pages for `redirectTo`; the password-confirmation check is shared with the account page.

---

## Later (post v1, already decided as deferred)

- Bug toggles (`GET/PUT /__test/bugs`) with the candidate bugs from tech-stack §4.
- SSE for queue position and order status.

## Resolved questions

| #   | Question                                | Answer                                                                                                                   |
| --- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 1   | GitHub repo                             | https://github.com/azeljkovic/testtix, commits as `azeljkovic`, local folder `/Users/aleksandar/code/aleksandar/testtix` |
| 2   | Seated only, or also general admission? | Both in v1 (shared `InventoryUnit` model, see C1.2, C3.1, C3.3)                                                          |
| 3   | Currency and locale                     | USD, English UI                                                                                                          |
| 4   | Max tickets per order                   | 6, configurable per event (default)                                                                                      |
| 5   | Guest checkout?                         | No, account with verified email required (default)                                                                       |
| 6   | Fake-payments framework                 | NestJS, for shared tooling (default)                                                                                     |
| 7   | Changelog tooling                       | Conventional Commits + release-please (default)                                                                          |
