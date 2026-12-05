# ImpactOS product roadmap

This roadmap uses `Impact_ProSports` as a reference for academy workflows that have been explored. It does not aim to copy its portal structure, database, or feature breadth.

## Product shape

- One configured academy: Impact Fit Academy.
- Admin web for academy operations.
- Installable web apps (PWA) for coaches (`/coach`) and parents (`/parent`), served by the same Next.js app as the admin workspace.
- A modular monolith: shared contracts, one API, one PostgreSQL database.
- Academy and relationship scope is enforced by the API; clients do not choose an academy ID.

## How the older reference informs this build

`Impact_ProSports` shows the workflows you validated: inquiry conversion, coach attendance, parent visibility, fees and receipts, progress notes, announcements, and operational reporting. The new repo carries these workflows into one web app (admin, coach, and parent areas) and one API. Inquiry intake and conversion, scheduling operations, attendance operations, and the first sport-labeled coach assessment/note flow are implemented. Provider-backed messaging, saved reports, and inquiry reporting remain future work.

The reference is a broader Next.js PWA with marketing, staff, and finance areas. ImpactOS is intentionally a single-academy API-backed product; its coach and parent apps are also a PWA, replacing the earlier Expo app (removed December 2026). Reuse its user journeys and product learnings, not its route tree or database schema.

## Delivery approach: module first

Continue module by module, with the admin portal as the current focus, then complete coach app workflows, then parent app workflows. A feature that crosses roles still starts with its shared API contract, persistence, and authorization rules before each client view is added. This gives each client a testable workflow while keeping one source of truth.

The detailed admin inventory, reference mapping, build order, finance decisions, and acceptance criteria are in [admin-implementation-plan.md](./admin-implementation-plan.md). The live dashboard, core student/catalog/coach/admissions/finance workflows, scheduling automation, attendance operations, and first coach progress slices are implemented in code. Staff permissions and token-based password recovery have an initial implementation; recovery delivery requires Resend configuration. Assessment templates, broader reports, and external announcement delivery remain gaps. This module-first sequence supersedes treating phase labels as a gate for the next task; phase groupings remain useful for scope and dependencies.

## Current state

**Foundation and initial feature slices are implemented. The coach and parent apps are now a PWA inside the web app; the full session, attendance, invite, and linked-child flows still need acceptance on academy phones. The backend suite, workspace type checks, and lint pass as of 2026-12-04. Admin work proceeds module by module; this is not yet pilot approval.**

### Implemented

| Area           | Current capability                                                                                                                                                                                                                                                                                     |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Identity       | Owner bootstrap, login, short-lived access tokens, rotating refresh sessions, logout, and current-user lookup.                                                                                                                                                                                         |
| Academy setup  | Disciplines, programs, batches, students, guardian contacts, and enrollments. Student plus guardian plus initial enrollment creation is transactional.                                                                                                                                                 |
| Admissions     | Owner inquiry queue with lead source and program interest, searchable status/follow-up filters, activity history, due dates, and transactional student/guardian/optional-enrollment conversion.                                                                                                        |
| Admin web      | Login, live academy dashboard, student/guardian lifecycle, catalog editing/capacity management, coach profile lifecycle, schedule/session creation, attendance review/correction, manual fees/expenses, attendance consistency, CSV reports, parent announcements, and academy name/timezone settings. |
| Coach app      | Installable PWA at `/coach` with Today, Classes, Students, Work, Profile, and notices; assigned sessions; location check-in/out; roster attendance with an offline queue; sport-labeled progress entries with parent visibility controls; weekly student feedback; name editing; class reminders 30 minutes before start. Payouts are not implemented. |
| Parent app     | Installable PWA at `/parent`; one-use invite redemption at `/invite`; linked-child switching; parent name editing; password change; read-only schedule, attendance (with a four-week trend), coach-shared progress, and statements/receipts; in-app notices; browser notifications for notices, attendance, and shared progress, each switchable; a Privacy and consent screen to withdraw or give consent per child. |
| Backend safety | Shared Zod contracts, academy-scoped queries and foreign keys, Argon2id passwords, hashed refresh/invite tokens, and audited attendance corrections.                                                                                                                                                   |
| Database       | Forward-only migrations include the finance ledger, expense register, announcements/read tracking, and admissions inquiry/activity tables. Migration `0010_married_skin.sql` adds the admissions records.                                                                                              |

### Verification snapshot

- 2026-12-04, after replacing the Expo app with the coach/parent PWA and adding consent and notification preferences: `pnpm lint` and `pnpm typecheck` pass for contracts, backend, and the web app.
- Backend integration suite passes: 12 files, 44 tests, including web push subscriptions, the push endpoint allowlist, one-time coach reminders, per-type notification preferences, parent consent withdrawal and re-grant, and migrations `0021_web_push`, `0022_drop_expo_push_devices` and `0023_notification_preferences`.
- Playwright (mocked API, production build), 5 tests pass: the owner journey (sign in, add a student to a batch, invite the parent); the coach attendance journey, including an offline save that syncs on reconnect; the parent journey (child, balance that excludes voided invoices, notices, profile); parent consent withdrawal hiding attendance and consent given again; and cross-role redirects.
- `next build` succeeds on Next.js 16.4.6. `pnpm audit` reports only zod 3 (fixed only in zod 4, a separate major migration); request bodies are capped at 32 KB, which limits exposure. Patched `body-parser` and `cross-spawn` are pinned through `overrides` in `pnpm-workspace.yaml` until their parents require them.
- Finance has no dedicated automated integration tests yet; finance-ledger and parent-finance isolation acceptance remains outstanding.
- Not yet checked on physical phones: installation, location check-in, offline attendance, and notification delivery (including iPhone Home Screen apps).

## Phase 1 — Academy operations closeout

The intended workflow is implemented:

```text
Owner creates a coach and assigns a batch
  → owner configures a recurring schedule and creates a dated session
  → coach records every student's attendance in the coach app
  → owner reviews attendance and can record an audited correction
  → invited parent sees only linked children's schedules and attendance
```

### Closeout gates

1. On a phone, open the web app over HTTPS, add it to the home screen, and verify coach sign-in and session loading. `NEXT_PUBLIC_API_URL` and `WEB_ORIGIN` must point at addresses the phone can reach.
2. Complete the coach flow on a device: open a session, mark students, finish attendance, then confirm it appears in admin review.
3. Correct one attendance record as owner and verify its history contains the old value, new value, reason, actor, and time.
4. Redeem a parent invite, confirm the linked child's schedule and attendance, and confirm an unrelated child cannot be read.
5. Rerun the browser E2E test in a clean test environment and add coverage for coach/parent-critical screens or record an equivalent repeatable device smoke procedure.
6. Verify dates and times and offline attendance recovery on academy devices. Scheduling and attendance use the configured academy timezone; device acceptance remains open.

### Known Phase 1 limits

- Batch coach assignments still cannot be unassigned.
- Parent invite codes are shown once for manual delivery; the app does not send email or SMS.
- Attendance now has a secure local retry queue, session-first review, filters, summaries, and CSV export. Attendance notifications reach linked parents and owners/staff who turned them on; notice and parent-visible progress notifications reach eligible parents. Delivery requires VAPID keys on the API, and on iPhone/iPad the app must be on the Home Screen.
- Staff permissions are API-enforced and owner-managed; email recovery requires Resend configuration. Additional staff lifecycle audit coverage remains.
- The E2E checks use mocked API responses, not a real backend.

Do not add these deferred features just to declare Phase 1 complete. The closeout is about proving the implemented workflow works on the intended clients.

## Finance module — first slice implemented

**Built:** owners can create manual student invoices, accept partial cash/UPI/bank payments, and record receipts. Discounts and full waivers require a reason; overpayments are rejected; refunds are tracked as reversals; invoice voids preserve a reason and are allowed only before any receipt exists. The parent app shows linked-child statements and receipts read-only; voided invoices are excluded from the balance due. Academy expenses can be recorded, reversed with a reason, summarized by period, and exported to CSV.

**Still needed:** run database-backed finance and parent-scope acceptance; get the academy owner to approve receipt contents and expense categories; broaden exports to attendance/enrollment/admissions; then design Razorpay verification and reconciliation. Coach payables/payouts remain intentionally blank until the owner agrees how coach compensation should work. The `Impact_ProSports` implementation is reference material only for that decision.

**Approved defaults:** manual monthly/term student charges; partial payments by cash, UPI, or bank transfer; reasoned discounts/waivers; refund reversals; no overpayments; parents read-only.

## Later phases

### Phase 3 — Athlete progress

**First slice built:** coaches can add sport-labeled assessment results or notes to a session and explicitly choose parent visibility; owners review entries in Analytics and parents see only shared entries for linked children. Coaches use free-form assessment names and values. Academy-defined measurement templates, trend charts, edit/correction history, and offline note capture remain.

### Phase 4 — Announcements and reminders

Parent in-app academy/batch announcements and browser notifications (Web Push) for notices, recorded attendance, and coach-shared progress are implemented, along with coach class reminders 30 minutes before start. Each person turns notifications on or off per device, and parents can switch notices, attendance, and progress notifications individually; preferences follow the account across devices. Owners and staff with attendance access can turn on attendance notifications from Account and notifications (`/account`). Parent name editing and password change are available; child names, schedules, attendance records, coach notes, and finance remain read-only and are corrected by the academy. Fee payment and fee reminders are deferred with the broader finance decision. Invite delivery remains manual. Parents can withdraw consent for a child, or give it again, from Profile → Privacy and consent; withdrawal hides that child's attendance and progress in the parent app and is kept in the consent history. Withdrawal does not yet stop academy-side processing or appear in the admin workspace. Delivery logs and external email/SMS delivery remain future work.

### Phase 5 — Reports and administration

Saved reports, inquiry reporting, configurable exports, academy-defined assessment templates, and fuller academy settings remain. Attendance, student directory, finance summary, and expense exports have first slices. Defer coach payouts until the academy defines the compensation rules.

### Phase 6 — Production readiness

Configured account recovery and staff permissions now have initial implementation; sanitized server diagnostics, monitoring, backups and restore drills, retention/export/deletion workflows, security review, production bootstrap, and deployment runbooks remain. These controls are prerequisites for real production data, not a substitute for product acceptance.

Keep the focused product shape. Defer multi-academy SaaS, marketplace, payroll, microservices, Kubernetes, and AI until actual academy operations demonstrate a need.
