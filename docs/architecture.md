# Architecture decisions

## Current delivery slice

SportDesk is a pnpm modular monolith with two applications: a Next.js web app and an Express API. The web app serves the administrator workspace and the coach (`/coach`) and parent (`/parent`) apps, which install as a Progressive Web App. PostgreSQL is accessed only by the API through Drizzle. `@sportdesk/contracts` is the shared Zod boundary for client/server requests and responses.

The initial deployment uses one configured academy. Operational routes derive the academy context from the authenticated user; clients cannot choose an academy ID. There is no academy registration, tenant switching, or subscription model.

The academy module supports disciplines, programs, batches, students, guardian contacts, and enrollments. Student registration can include a guardian and an initial batch assignment in one database transaction. Batch capacity is enforced while the batch row is locked, and active duplicate enrollments are prevented by a partial unique index. Related rows carry academy ownership, and composite foreign keys prevent linking records or creators across academies.

Phase 1 adds coach accounts and batch assignments, recurring batch schedules, dated training sessions, attendance, correction history, and one-use guardian access invites. Coach reads and writes are restricted to assigned batches. Parent reads go through guardian-to-student relationships and cannot accept a student ID as proof of access. Session attendance is immutable to coaches after completion; owners correct it through an audited operation.

## Authentication

- Passwords are hashed with Argon2id.
- Access JWTs are short-lived and contain a session ID, not an authoritative role claim.
- Every authenticated API request checks that the session is still active and loads the current user's role from PostgreSQL.
- Refresh credentials are random opaque values. Only their SHA-256 hashes are stored, and a refresh atomically rotates the stored hash.
- Refresh credentials use an HttpOnly, SameSite=Lax cookie for every role. Access tokens are held in memory only. The web app and API must be on the same site (same registrable domain) for the cookie to be sent.
- Browser cookie endpoints validate the `Origin` header. CORS is configured for the single web app origin.
- Owners have admin access. Staff have no implied permissions and remain denied until staff permission management is implemented.
- Coach operations require the coach role and an active batch assignment. Parent reads require the parent role and a linked guardian record. Owner operations derive academy scope from the authenticated user.
- Parent invite tokens are random, expire after seven days, are usable once, and are stored only as SHA-256 hashes. The raw code is returned only to the owner who creates it. Delivery is manual in this phase.
- Student, guardian, attendance, schedule, and session inputs are validated by shared Zod contracts before repository access.

## Coach and parent PWA

- After sign-in the web app routes by role: owners and staff to the admin workspace, coaches to `/coach`, parents to `/parent`. Each area also checks the role before rendering, and the API enforces it.
- `public/sw.js` is a small hand-written service worker. Build assets and icons are cache-first; page navigations are network-first with the last copy of that page, then `/offline`, as fallback. API requests are never intercepted, so no academy data is cached by the service worker. It registers only in production builds unless `NEXT_PUBLIC_ENABLE_SERVICE_WORKER=true`.
- Offline attendance saves are stored in IndexedDB (`sportdesk-offline`), keyed by coach and session, and replayed when the browser reports it is back online. A save is queued only when the request never reached the API; a rejected save is kept with its error for the coach to retry or discard.
- Notifications use Web Push with VAPID keys held by the API. The `web_push_subscriptions` table stores each browser subscription against a user. The API sends only to known browser push service hosts, drops subscriptions the push service reports as gone (404/410), and removes a device's subscription when its user signs out. The `notification_preferences` table holds one row per user with a switch for each notification type; recipients are filtered in the send query, and a missing row means every type is on.
- Coach class reminders run inside the API process every `COACH_REMINDER_INTERVAL_MINUTES`. Each sweep claims scheduled sessions starting within 30 minutes by setting `training_sessions.coach_reminder_sent_at` in the same update, so several API instances never send the same reminder twice.

## Database changes

Database changes are version-controlled under `apps/backend/drizzle`; every migration must have a matching Drizzle journal entry and snapshot. Production migrations are not run from application startup. Local bootstrap is an explicit command and is disabled in production.

## Remaining module boundaries

Finance, progress, notifications, reports, and staff permission administration will be implemented as backend modules. Each module owns its contracts, routes, service rules, persistence, and tests where module complexity justifies that split.
