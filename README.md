# Sport Desk

Sport Desk is a modular academy operations system being built for Impact Fit Academy. The project is delivered in small slices. Identity and academy records are established, and initial admin, coach, parent, finance, reporting, and announcement workflows are implemented. The coach/parent operations flow and finance records still need acceptance on their intended clients and database before pilot use.

## Workspace

- `apps/admin` — Next.js 16 web application: the administrator workspace plus the coach (`/coach`) and parent (`/parent`) apps, which install as a Progressive Web App (PWA).
- `apps/backend` — Express API, Drizzle schema, and migrations.
- `packages/contracts` — shared Zod request and response contracts.
- `deploy` — production Docker Compose stack (PostgreSQL, API, web app, and Caddy for HTTPS) and the server setup guide.

## Product design reference

[`docs/master-design-guide.md`](docs/master-design-guide.md) is the shared design reference for the full project: public-facing pages, the administrator ERP, and coach and parent experiences on web and mobile. Project contributors should follow it for UI, UX, content, accessibility, and responsive behavior. The root [`AGENTS.md`](AGENTS.md) makes this guidance apply across the workspace.

The clients call the backend API. Only the backend connects to PostgreSQL.

## Requirements

- Node.js 22.13 or later.
- pnpm 12.14.0.
- Docker Compose for a local PostgreSQL instance, or another development PostgreSQL database.

Install pnpm if it is not available through Corepack:

```sh
npm install --global pnpm@12.14.0
```

## Local setup

1. Copy the root `.env.example` to `.env` and generate a random `JWT_ACCESS_SECRET` of at least 32 characters. The example database URL is for the local Compose database only. Configure `RESEND_API_KEY` and `EMAIL_FROM` to enable password recovery mail. Copy `apps/admin/.env.example` to `apps/admin/.env.local` only when you need to override the API address or test the service worker in development. To try browser notifications, set the three `WEB_PUSH_*` values (generate them with `pnpm --filter @sportdesk/backend push:vapid-keys`).
2. Start local PostgreSQL: `docker compose up -d postgres`.
3. Install packages: `pnpm install`.
4. Apply the checked-in migrations: `pnpm --filter @sportdesk/backend db:migrate`.
5. Set the local academy and owner bootstrap values in `.env`, then run `pnpm --filter @sportdesk/backend db:bootstrap-owner`. This command refuses to run in production and will not add another user if the database already has one.
6. To populate a local product-review dataset, run `ALLOW_DEMO_SEED=true pnpm --filter @sportdesk/backend db:seed-demo`. This adds four demo coaches, four parent logins linked to five students, four batches, several weeks of sessions and attendance, visible feedback, sample fee records, an expense, and an announcement. The command refuses production, requires explicit opt-in, never deletes data, and only runs once per academy. Demo password: `ImpactCoach!2026` (all records are synthetic).
7. Start the API and web app: `pnpm dev`. Owners and staff land on the admin workspace; coaches are sent to `/coach` and parents to `/parent`. Parents redeem an invite code at `/invite`.
8. To try the coach or parent app on a phone, follow [Test on a phone](#test-on-a-phone).

The owner bootstrap command is an explicit local-development tool, not a public signup route. Do not point the local Compose setup or bootstrap command at production data.

## Coach and parent app (PWA)

The coach and parent experiences are part of the web app rather than a separate native app:

- **Install:** a web app manifest and service worker (`apps/admin/public/sw.js`) let people add Sport Desk to their home screen. The service worker caches only build assets, icons, and visited page shells; it never caches API responses, so student and family data is not stored by it.
- **Offline attendance:** if a coach saves attendance without a connection, the save is kept in IndexedDB on that device, scoped to the coach, and synced when the connection returns. Saves the server rejects stay on the device for the coach to retry or discard.
- **Check-in location:** check-in and check-out send the browser's location (high accuracy, at most 100 m uncertainty); the API checks it against the branch geofence when one is configured.
- **Notifications:** turned on from the Profile page. Subscriptions are stored per user and device, removed on sign-out, and sent only to known browser push services.
- **Deployment:** serve the web app over HTTPS. Keep the API on the same site (for example `app.example.com` and `api.example.com`) so the SameSite=Lax refresh cookie is sent.

### Test on a phone

Phones allow installing, location check-in, and notifications only on HTTPS pages, so expose your local web app through an HTTPS tunnel. The web app can forward API calls, so one tunnel serves both.

1. In `apps/admin/.env.local`, set:

   ```sh
   API_PROXY_TARGET=http://localhost:4000
   NEXT_PUBLIC_API_URL=/api/v1
   NEXT_PUBLIC_ENABLE_SERVICE_WORKER=true
   ```

2. Start a tunnel to port 3000, for example `cloudflared tunnel --url http://localhost:3000` or `ngrok http 3000`, and note its `https://` address.
3. Set `ALLOWED_DEV_ORIGINS` in `apps/admin/.env.local` to the tunnel's hostname (no `https://`), and `WEB_ORIGIN` in the root `.env` to its full `https://` address. Restart `pnpm dev`.
4. On the phone, open the tunnel address, sign in, and add the app to the home screen. Turn on notifications from Profile. On iPhone and iPad, open the app from the Home Screen first.

While the tunnel runs, anyone with its address can reach your development server. Use the demo data, and stop the tunnel when you're done. Quick tunnels get a new address each time, so repeat step 3 when it changes.

In production, either serve the API on a sibling subdomain (`app.example.com` and `api.example.com`) with `WEB_ORIGIN` set to the app's address, or route `/api/v1` to the API from the same host through your reverse proxy.

## Deploy to production

[`deploy/README.md`](deploy/README.md) sets up the whole product on one server with Docker Compose: PostgreSQL, the API, the web app, and Caddy for automatic HTTPS on a single address. It covers an Oracle Cloud free-tier server, first owner setup (`db:setup-owner`, which only runs on an empty database), updates, and backups.

## Checks

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
```

Backend integration tests apply the checked-in migrations to an isolated in-memory PostgreSQL engine (PGlite) and use synthetic accounts and records. They do not connect to a live database. For a local server migration, use the disposable Compose database.

## Current implementation boundary

Phase 0 provides short-lived access tokens, rotating database-backed refresh sessions, strict environment parsing, owner-only admin access, and the first academy records workflow. Owners can configure disciplines, programs, and batches; register students; add a guardian contact; and assign a student to a batch. Student creation, guardian linking, and an initial enrollment are atomic. Academy scope comes from the authenticated user.

Phase 1 includes coach accounts and batch assignments, editable recurring schedules with idempotent session generation, session reschedule/cancel controls, coach class check-in/out, attendance with an on-device offline queue, owner session-first attendance review and audited corrections, expiring parent access invites, and parent views limited to linked children. Check-in opens 15 minutes before the session; checkout is available once it starts. Browser notifications (Web Push) cover attendance, notices, and shared progress for parents (each switchable), attendance for owners and staff (from Account and notifications), and remind coaches 30 minutes before a class; they need VAPID keys on the API. On iPhone and iPad, notifications work only after the app is added to the Home Screen (iOS/iPadOS 16.4 or later). Physical-device workflow checks remain before calling it pilot-ready. See [the product roadmap](docs/product-roadmap.md) for acceptance gates and the next phase.

The implementation intentionally keeps the product focused on one configured academy. The initial finance slice supports manual charges, offline receipts, refunds, expenses, and parent read-only statements; online payments are not connected. Admissions supports manual and public website inquiry intake, follow-up history, source tracking, live overview metrics, and conversion into a student with an optional enrollment. Google Forms synchronization is not yet implemented; see [the intake setup and current limits](docs/admissions-intake.md). Staff accounts have owner-managed API permissions and token-based password recovery when Resend delivery is configured. Coaches can record sport-labeled progress entries and choose parent visibility; academy-defined assessment templates and history corrections remain open. The dashboard shows no fabricated operational metrics. See [the product roadmap](docs/product-roadmap.md) for current acceptance gates and gaps.
