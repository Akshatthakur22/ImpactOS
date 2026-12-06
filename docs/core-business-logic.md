# Core business logic — end-to-end reference

This document describes the behavior implemented in the repository as inspected on 4 December 2026 and updated on 6 December 2026. It is a code-derived reference, not a product promise: where behavior is partial or unaccepted, that is called out explicitly. The backend and database constraints are authoritative; a hidden button or a client-side check does not grant or remove access.

## 1. Product scope at a glance

Sport Desk is a single-configured-academy operations system with two applications: the web app (`apps/admin`), which serves the administrator workspace and the installable coach (`/coach`) and parent (`/parent`) apps, and the versioned API/database (`apps/backend`). Shared request/response validation lives in `packages/contracts`.

The core operating chain is **Academy → Branch → Discipline/Sport → Program → Batch → Schedule → Session → Attendance**, connected to **Student → Guardian → Enrollment**, with admissions feeding student registration, finance tracking charges/receipts/expenses, progress storing coach observations, and announcements communicating to users.

There are **16 business capability areas** below: identity/access; academy settings; branches; catalog; students/guardians/enrollment; admissions; coaches/assignments; schedules/sessions; attendance; finance; expenses; progress/feedback; announcements; push; dashboard; reports/exports. These are capability groupings, not a claim that each has a complete production workflow.

## 2. Actors and access rules

| Actor | Main work | Enforced access model |
| --- | --- | --- |
| Owner | Full academy administration, configuration, finance, reports, access management | Owner-only operations or all relevant staff permissions |
| Staff | Delegated administration | Each administrative API checks the required academy permission; permissions are owner-managed |
| Coach | Assigned class execution and student progress | Own profile/sessions/roster, only while active and assigned to the batch/session |
| Parent/guardian | Linked-child information, consent, notices | Reads are limited to authenticated guardian-to-student links; progress is further limited to entries shared with parents. Attendance and progress also need the guardian's consent; the class timetable and fee statement stay visible after consent is withdrawn |
| Public inquiry submitter | Submit an academy inquiry | Only the public inquiry intake endpoint; does not create a student or account |

Every protected request reloads the active user/session from the backend. The academy ID comes from that authenticated identity, not a client-supplied academy selector. Database composite foreign keys also constrain related records to one academy. Permissions govern routes; parent and coach routes apply relationship-level checks.

## 3. End-to-end academy lifecycle

### 3.1 Configure the academy

An owner configures academy name and IANA timezone; currency and slug are read-only in the current settings flow. The academy timezone controls local session dates, dashboard “today,” schedule generation, and date-based reporting. Branch records hold name/address, active state, and optional geofence coordinates/radius. Geofencing is used for coach presence only when the branch location is configured.

### 3.2 Configure the sports catalog and batches

The catalog is hierarchical: discipline → program → batch. Administrators can create and edit names and active state, set batch capacity and related catalog records, and inspect active roster counts. An inactive parent cannot receive new child records/enrollments. A discipline or program with active children cannot be archived; a batch with active enrollments cannot be archived; capacity cannot be lowered below current active enrollment. Existing history remains available.

### 3.3 Admit and register a student

An inquiry can enter through the public form or the administrator intake flow. It records contact/student details, source, program interest, status, follow-up date, and activity history. Staff can search/filter the queue, add call/message/visit/trial/note/status activity, and schedule follow-up. Inquiry states are `new`, `contacted`, `follow_up`, `trial_scheduled`, `converted`, and `lost`.

Conversion is transactional: it creates the student, guardian relationship, and optionally an enrollment in a selected batch, then marks the inquiry converted and records conversion activity. It validates academy ownership, active catalog records, and batch capacity; a failed conversion must not leave partial student/enrollment records. Separately, administrators may directly create a student, guardian contact and initial enrollment atomically. Student lifecycle statuses are `lead`, `pending`, `active`, `suspended`, `completed`, and `withdrawn`; changing to suspended/completed/withdrawn closes active enrollments. Enrollment statuses are active/completed/suspended/withdrawn; ending and re-enrolling preserves history.

The guardian invite is a separate account-linking step. The owner issues/reissues or revokes an invite. A random token is stored as a hash, expires after seven days, and is redeemable once; the invite value is shown once for academy-managed delivery. The parent sets their password on redemption. A guardian may be linked to multiple students; access only follows explicit links.

### 3.4 Assign coaches and schedule sessions

Administrators create coach user/profile records, edit contact/specialization details, activate/deactivate accounts, and assign coaches to batches. A coach can only execute sessions for assigned batches. Removing an assignment does not erase history. A coach account with historical attendance/progress cannot be hard-deleted; deactivation preserves attribution and revokes active sessions.

An administrator creates recurring batch schedules using local academy time and may generate sessions over a date range. Generation is idempotent: repeating the same request does not duplicate occurrences. Session instants are stored in UTC and rendered in academy time. Scheduled sessions may be rescheduled or cancelled only before attendance has been recorded; cancellation is retained as a status and is not counted as absence. Schedule deactivation prevents future generation without deleting prior sessions.

### 3.5 Run a class and record attendance

The coach app lists the coach's own sessions, roster, and class actions. With configured branch geofence, check-in validates the reported location. Check-in opens **15 minutes before** scheduled start; check-out is allowed after scheduled start and requires a prior check-in. Completing a class requires the coach's check-in and an attendance status for each currently enrolled student (a class with no enrolled students can be completed); completing also checks the coach out if they had not. Check-in, attendance saves and completion lock the class, so they cannot interleave. Each class keeps the branch and venue its schedule had when the class was created, so moving a schedule to another branch changes only classes created afterwards. Attendance statuses are `present`, `absent`, `late`, and `excused`; only active students enrolled in that batch can be marked.

Coach attendance saves made without a connection are queued on the device (IndexedDB) and synced when it reconnects; saves the server rejects wait for the coach to retry or discard them. The server remains authoritative when queued updates sync. Owners/staff review attendance by session and can filter by date, batch, coach, and status. Corrections require authorization and a reason; the change and correction-history record (old/new status, actor, reason, time) are committed together. Coaches cannot edit a completed session. Cancelled sessions are excluded from attendance rates. When a coach completes a class, owners/staff and the linked parents who turned on notifications get a browser notification; this requires VAPID keys on the API.

### 3.6 Record student progress

An assigned coach can add progress for a student in a session using a sport-labeled assessment name, optional value, and/or coach note. At least a value or note is required. The coach chooses whether each entry is parent-visible; it is private by default. Owners can review progress. Parents only see parent-visible entries for their linked children. Coach feedback/profile endpoints also support coach-side student feedback/history. Assessment templates, robust correction/history tooling, and trend analytics are not complete.

### 3.7 Record fees and academy expenses

Charges are manually created per student and period; this is not automatic recurring billing. Amounts are stored as integer minor units (paise for INR). A charge can include a reasoned discount or full waiver. Parents receive read-only statements for linked students.

Payments may be partial and are recorded against an issued charge by cash, UPI, or bank transfer. Overpayment is rejected. Remaining balance and open/paid/overdue presentation are derived from charge and receipt data. Requests support idempotency; reusing a request key with different details is a conflict. Refunds are recorded as reversals against a payment and cannot exceed the still-refundable amount. A charge with any payment history cannot be voided; voiding requires a reason. This ledger does not connect to a payment gateway.

Owners/delegated expense managers create paid academy expense records. Voiding an expense requires a reason and retains the record. Date-range summaries and CSV exports derive totals from current ledger records and reversals; they are not a full accounting/profit statement. Coach compensation, payroll, and payout rules do not exist.

### 3.8 Communicate and review

Administrators create announcements as drafts, publish or archive them, and target everyone, parents, or coaches; parent/coach targeting can be batch-specific. Parent and coach apps list announcements they are entitled to see and can mark them read. External email/SMS/broadcast delivery is not implemented. People turn browser notifications on or off per device from their profile; a device's subscription is removed on sign-out. Publishing a notice to parents sends a notification to parents in its audience. Coaches get a reminder 30 minutes before each assigned class. All notifications require VAPID keys on the API.

The dashboard reports live academy-scoped counts and today's sessions/attendance in academy local time; it should not fabricate unavailable numbers. Reports include attendance export, student directory export, finance summary, and expense period export. Available filters and permissions apply to the backend query; there is no saved custom report builder.

## 4. Capability inventory and current boundary

| # | Capability | Implemented behavior | Known boundary |
| --- | --- | --- | --- |
| 1 | Identity and sessions | Login, `/me`, refresh rotation, logout, password change/reset; the refresh token lives only in an HttpOnly cookie (web app only) | Reset email requires SMTP settings; login rate limiting is in-process |
| 2 | Staff access | Owner creates/deactivates staff and grants enumerated permissions | No general policy editor beyond the permission list |
| 3 | Academy settings | Name/timezone editing; currency/slug read-only | Single configured academy; no self-service academy signup |
| 4 | Branches | Branch CRUD/active state and geofence configuration | Physical geofence acceptance required |
| 5 | Catalog | Discipline/program/batch lifecycle, capacity and active roster constraints | Full batch operations/calendar detail is still partial |
| 6 | Student lifecycle | Search/list/detail, guardian contact, status, enrollment history/end/re-enroll | No DOB/medical capture, shared guardian administration depth, bulk workflows, or full audit history |
| 7 | Admissions | Public/manual inquiries, source, follow-up/activity, conversion | No Google Forms sync, bulk import, configurable sources, or source analytics |
| 8 | Coaches | Create/edit/activate, assignments, detail, account session revocation | Compensation/payroll excluded |
| 9 | Schedule and sessions | Recurring rules, idempotent generation, session reschedule/cancel | Device/timezone and calendar workflow acceptance outstanding |
| 10 | Attendance | Coach marking, offline retry, owner correction history, filters/summary/export | Physical-device offline acceptance outstanding |
| 11 | Fees | Charges, waiver/discount, receipts, refund, void, linked-parent statements | No online checkout/webhooks or automatic invoicing |
| 12 | Expenses | Paid expense entry, reasoned void, range summary/CSV | Not a general ledger/accounting product |
| 13 | Progress and feedback | Session assessments/notes, visibility controls, coach feedback/history | Templates, trend reports, and robust amendment flow are incomplete |
| 14 | Announcements | Draft/publish/archive, audience and batch targeting, read state | No external broadcast delivery/preferences |
| 15 | Dashboard and reports | Live operational dashboard and current CSV reports | No inquiry/finance dashboard metrics, saved report builder, trends, or scheduled reports |
| 16 | Coach/parent PWA and notifications | Installable coach/parent apps, offline attendance queue, Web Push subscriptions, coach class reminders | VAPID keys and physical-device acceptance required; iPhone/iPad notifications need the app on the Home Screen; per-type preferences live in `notification_preferences` (no row means everything is on) |

## 5. State and invariant reference

- **User roles:** owner, staff, coach, parent. A disabled account cannot continue protected operations.
- **Student states:** lead, pending, active, suspended, completed, withdrawn.
- **Enrollment states:** active, completed, suspended, withdrawn. Only valid active catalog/batch records accept new enrollment; capacity applies to active enrollment.
- **Session states:** scheduled, completed, cancelled. A cancelled session is not an absence; completed attendance is immutable to the coach.
- **Attendance states:** present, absent, late, excused. Only active students enrolled in the session batch are eligible.
- **Charge states:** issued, voided. Voided charges cannot accept payments; payment-history charges cannot be voided.
- **Expense states:** recorded, voided. Voids retain history and require a reason.
- **Announcement states:** draft, published, archived. Only published and audience-eligible notices are returned to recipients.
- **Inquiry states:** new, contacted, follow_up, trial_scheduled, converted, lost.
- Academy scope and relationship checks apply across all these records; historical data is preserved for operational and financial attribution.

## 6. Cross-cutting business rules

1. **Server authority:** all validation, permission checks, academy scope, role checks, and relationship checks are enforced by the API and database.
2. **Atomicity:** student + guardian + initial enrollment, inquiry conversion, attendance correction + audit row, and ledger operations use transactional writes where consistency requires them.
3. **History over destructive edits:** attendance corrections, refunds, expense voids, and lifecycle changes preserve attributable history; coach deletion is blocked when history exists.
4. **Time:** schedules are interpreted in academy timezone and stored as UTC instants. Date queries and daily views must use academy-local boundaries.
5. **Privacy:** guardian access requires a link; parent visibility of progress is explicit per entry; student directory export is privacy-aware; no child data is sent to AI services.
6. **Money:** use integer minor units; do not infer coach payroll or profit; no gateway payment is trusted because no gateway is integrated.
7. **No fabricated metrics:** dashboard/report values must come from persisted source records; unavailable metrics should remain absent.

## 7. Main records in the data model

The schema currently contains **36 core tables**: academies, users, branches, auth sessions, user permissions, password reset tokens, web push subscriptions, notification preferences, disciplines, programs, batches, students, inquiries, inquiry activities, inquiry source submissions, guardians, guardian invites, student-guardian links, guardian consents, enrollments, finance counters, fee charges, fee payments, fee refunds, academy expenses, coach profiles, batch-coach assignments, academy announcements, announcement reads, batch schedules, training sessions, coach session presence, attendance records, progress entries, coach-student feedback, and attendance corrections.

These records form the system of record. API routes and shared Zod contracts validate external inputs; services apply business decisions and translate domain failures; repositories perform academy-scoped persistence; Drizzle migrations define the deployed database structure.

## 8. What “end to end complete” still requires

Code presence alone does not establish pilot readiness. The repository documentation identifies remaining acceptance for physical coach/parent devices, offline attendance replay, timezone/calendar cases, notification setup (VAPID keys), finance flows against a migrated database, parent isolation on phones, and owner review of receipt/CSV formats. Broader lifecycle/audit, assessment templates/history, intake import/analytics, external communication, custom reports, and production security/operations requirements are also open. See `docs/product-roadmap.md`, `docs/admissions-intake.md`, and `docs/security.md` for those acceptance gates.

## 9. Source map

- Business rules and endpoints: `apps/backend/src/modules/*` and `apps/backend/src/db/*repository.ts`. Operations is split by area: `modules/operations/*.routes.ts` (branches, coaches, schedules, attendance, coach classes) and `db/operations/*.ts`. Password reset is in `modules/auth`.
- API errors: every module's error extends `DomainError` (`apps/backend/src/errors.ts`) and is answered as `{ error: { code, message, requestId } }`
- Table constraints and relations: `apps/backend/src/db/schema.ts` and `apps/backend/drizzle/*.sql`
- API input/output contracts: `packages/contracts/src/index.ts`
- Administrator workflows: `apps/admin/src/features/`
- Coach and parent app workflows: `apps/admin/src/features/coach/` and `apps/admin/src/features/parent/`
- Product/design authority: `docs/master-design-guide.md`
- Architecture and acceptance boundaries: `docs/architecture.md`, `docs/product-roadmap.md`, `docs/admissions-intake.md`, `docs/security.md`
